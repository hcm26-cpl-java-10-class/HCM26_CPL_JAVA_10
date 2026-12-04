package com.example.starter_project_2025.system.training;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.system.trainingprogram.ProgramStatus;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgram;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgramRepository;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigInteger;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;

@Service
public class ClassCodeService {
    private static final Map<String, String> TRAINEE_CODES = Map.of(
            "fresher", "FR", "intern", "IN", "junior", "JR", "senior", "SR", "campus", "CA");
    private static final int MAX_ATTEMPTS = 16;
    private static final int MAX_CODE_LENGTH = 30;
    private final TrainingClassRepository repository;
    private final TrainingProgramRepository programs;
    private final TrainingClassService classes;
    private final TransactionTemplate allocation;

    public ClassCodeService(TrainingClassRepository repository, TrainingProgramRepository programs,
                            TrainingClassService classes, PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.programs = programs;
        this.classes = classes;
        allocation = new TransactionTemplate(transactionManager);
        allocation.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public record Suggestion(String code) {}

    @Transactional(readOnly = true)
    public Suggestion suggest(String site, LocalDate startDate, String traineeType, Long programId) {
        return new Suggestion(nextCode(prefix(site, startDate, traineeType, activeProgram(programId, false))));
    }

    public TrainingClassDTO create(TrainingClassDTO input, Long programId) {
        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            try {
                return allocation.execute(transaction -> createWithNextCode(input, programId));
            } catch (ConflictException conflict) {
                // The unique constraint arbitrates across application instances and manual creates.
                // A failed transaction must roll back before reading the next available suffix.
                if (attempt == MAX_ATTEMPTS - 1) {
                    throw new ConflictException("Có nhiều lớp đang được tạo đồng thời. Vui lòng thử lại.");
                }
            }
        }
        throw new IllegalStateException("Class code allocation did not complete");
    }

    private TrainingClassDTO createWithNextCode(TrainingClassDTO input, Long programId) {
        TrainingProgram program = activeProgram(programId, true);
        if (!program.getCode().equalsIgnoreCase(input.getProgram().trim())
                && !program.getName().equalsIgnoreCase(input.getProgram().trim())) {
            throw new BadRequestException("Chương trình đào tạo không khớp với lựa chọn đã gửi.");
        }
        TrainingClassDTO generated = new TrainingClassDTO();
        BeanUtils.copyProperties(input, generated);
        generated.setCode(nextCode(prefix(input.getSite(), input.getStartDate(), input.getTraineeType(), program)));
        if (input.getName().equals(input.getCode())) generated.setName(generated.getCode());
        return classes.create(generated);
    }

    private TrainingProgram activeProgram(Long id, boolean lock) {
        if (id == null) throw new BadRequestException("Vui lòng chọn chương trình đào tạo.");
        return (lock ? programs.findForClassSetup(id) : programs.findById(id))
                .filter(p -> Boolean.TRUE.equals(p.getIsActive()) && p.getStatus() == ProgramStatus.ACTIVE)
                .orElseThrow(() -> new BadRequestException("Chương trình đào tạo phải đang hoạt động."));
    }

    private String prefix(String site, LocalDate startDate, String traineeType, TrainingProgram program) {
        String region = site == null ? "" : site.trim().toUpperCase(Locale.ROOT);
        String audience = traineeType == null ? null : TRAINEE_CODES.get(traineeType.trim().toLowerCase(Locale.ROOT));
        if (!region.matches("[A-Z]{2,5}")) throw new BadRequestException("Khu vực phải có mã từ 2 đến 5 chữ cái.");
        if (startDate == null || startDate.getYear() < 1) throw new BadRequestException("Vui lòng chọn ngày bắt đầu hợp lệ.");
        if (audience == null) throw new BadRequestException("Đối tượng đào tạo không hợp lệ để sinh mã lớp.");
        String source = program.getTechnicalGroup();
        if (source == null || source.isBlank()) source = program.getCode();
        String programCode = Normalizer.normalize(source, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .replace('đ', 'd').replace('Đ', 'D').toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        String prefix = region + String.format(Locale.ROOT, "%02d", startDate.getYear() % 100)
                + "_" + audience + "_" + programCode + "_";
        if (programCode.isEmpty() || prefix.length() + 2 > MAX_CODE_LENGTH) {
            throw new BadRequestException("Mã nhóm kỹ thuật hoặc chương trình quá dài để sinh mã lớp. Vui lòng nhập mã thủ công.");
        }
        return prefix;
    }

    private String nextCode(String prefix) {
        BigInteger maximum = BigInteger.ZERO;
        String pattern = prefix.replace("_", "!_") + "%";
        for (String code : repository.findCodeCandidates(pattern)) {
            String suffix = code.substring(prefix.length());
            if (suffix.matches("[0-9]+")) maximum = maximum.max(new BigInteger(suffix));
        }
        String code = prefix + String.format(Locale.ROOT, "%02d", maximum.add(BigInteger.ONE));
        if (code.length() > MAX_CODE_LENGTH) throw new BadRequestException("Đã hết số thứ tự cho cấu trúc mã lớp này. Vui lòng nhập mã thủ công.");
        return code;
    }
}
