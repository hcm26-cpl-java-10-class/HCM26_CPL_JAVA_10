package com.example.starter_project_2025.system.auth.twofactor;

import com.example.starter_project_2025.system.rbac.user.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;

@Service
public class TwoFactorRecoveryCodeService {

    private static final int RECOVERY_CODE_COUNT = 10;
    private static final int RECOVERY_CODE_BYTES = 12;

    private final UserRecoveryCodeRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom secureRandom;
    private final Clock clock;

    @Autowired
    public TwoFactorRecoveryCodeService(
            UserRecoveryCodeRepository repository,
            PasswordEncoder passwordEncoder
    ) {
        this(repository, passwordEncoder, new SecureRandom(), Clock.systemUTC());
    }

    TwoFactorRecoveryCodeService(
            UserRecoveryCodeRepository repository,
            PasswordEncoder passwordEncoder,
            SecureRandom secureRandom,
            Clock clock
    ) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.secureRandom = secureRandom;
        this.clock = clock;
    }

    @Transactional
    public List<String> replaceCodes(User user) {
        repository.deleteAllByUser_Id(user.getId());

        List<String> visibleCodes = new ArrayList<>(RECOVERY_CODE_COUNT);
        List<UserRecoveryCode> storedCodes = new ArrayList<>(RECOVERY_CODE_COUNT);
        for (int index = 0; index < RECOVERY_CODE_COUNT; index++) {
            byte[] randomCode = new byte[RECOVERY_CODE_BYTES];
            secureRandom.nextBytes(randomCode);
            String normalizedCode = HexFormat.of().withUpperCase().formatHex(randomCode);
            String visibleCode = formatCode(normalizedCode);

            UserRecoveryCode entity = new UserRecoveryCode();
            entity.setUser(user);
            entity.setCodeHash(passwordEncoder.encode(normalizedCode));
            storedCodes.add(entity);
            visibleCodes.add(visibleCode);
        }

        repository.saveAll(storedCodes);
        return List.copyOf(visibleCodes);
    }

    @Transactional
    public boolean consumeCode(Long userId, String suppliedCode) {
        String normalizedCode = normalizeCode(suppliedCode);
        if (normalizedCode == null) {
            return false;
        }

        List<UserRecoveryCode> unusedCodes = repository.findUnusedByUserIdForUpdate(userId);
        UserRecoveryCode matchedCode = null;
        for (UserRecoveryCode candidate : unusedCodes) {
            if (passwordEncoder.matches(normalizedCode, candidate.getCodeHash())) {
                matchedCode = candidate;
            }
        }
        if (matchedCode == null) {
            return false;
        }

        matchedCode.setUsedAt(LocalDateTime.now(clock));
        repository.save(matchedCode);
        return true;
    }

    @Transactional
    public void deleteAll(Long userId) {
        repository.deleteAllByUser_Id(userId);
    }

    private String normalizeCode(String suppliedCode) {
        if (suppliedCode == null) {
            return null;
        }
        String normalized = suppliedCode.replace("-", "")
                .replaceAll("\\s", "")
                .toUpperCase(Locale.ROOT);
        if (normalized.length() != RECOVERY_CODE_BYTES * 2
                || !normalized.chars().allMatch(character ->
                character >= '0' && character <= '9' || character >= 'A' && character <= 'F')) {
            return null;
        }
        return normalized;
    }

    private String formatCode(String normalizedCode) {
        StringBuilder formatted = new StringBuilder(normalizedCode.length() + 5);
        for (int index = 0; index < normalizedCode.length(); index += 4) {
            if (formatted.length() > 0) {
                formatted.append('-');
            }
            formatted.append(normalizedCode, index, index + 4);
        }
        return formatted.toString();
    }
}
