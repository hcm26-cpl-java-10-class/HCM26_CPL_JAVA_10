package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.base.dataio.importer.result.RowError;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.util.InitialPassword;
import com.example.starter_project_2025.system.auth.util.PasswordPolicy;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.rbac.role.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

/**
 * Imports users from a spreadsheet. The whole file is imported or nothing at all: when any row has an
 * error, no account is created or changed and every row to fix is reported.
 *
 * <ul>
 *   <li>Email not in the system: a new account. Date of Birth, Gender and at least one Role are required.</li>
 *   <li>Email already in the system: the account is updated; an empty cell keeps the current value, and
 *       Roles / Departments, when filled, replace the current ones.</li>
 *   <li>Password empty on a new account: the first password is built from the email and the date of birth
 *       (see {@link InitialPassword}).</li>
 *   <li>Role names and department codes ignore upper and lower case.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class UserImportService {

    private static final int MAX_MESSAGE_LENGTH = 500;

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^\\+?\\d{8,15}$");
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9._-]{3,50}$");
    private static final Pattern DATE_PATTERN = Pattern.compile("^(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:[T ].*)?$");

    /**
     * Initial passwords follow a known pattern (email + date of birth), so a slow hash protects nothing there:
     * they use the cheapest bcrypt cost. A hash carries its own cost, so signing in works as usual.
     */
    private static final PasswordEncoder INITIAL_PASSWORD_ENCODER = new BCryptPasswordEncoder(4);

    private final UserImportFileReader fileReader;
    private final UserImportCatalog importCatalog;
    private final UserRepository userRepository;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final PlatformTransactionManager transactionManager;
    private final StudentUserCodeGenerator studentUserCodeGenerator;

    /** What has to be saved for one row of the file. Nothing is changed until every row is valid. */
    private static final class Plan {
        final int rowNumber;
        final String email;
        final Long userId;

        String firstName;
        String lastName;
        String phone;
        String description;
        String username;
        String employeeCode;
        LocalDate dateOfBirth;
        Gender gender;
        Set<Role> roles;
        Set<Department> departments;

        String password;
        boolean initialPassword;
        String passwordHash;
        /** Student code prepared for this account (see assignStudentCodes); null when it needs none. */
        String userCode;

        Plan(int rowNumber, String email, Long userId) {
            this.rowNumber = rowNumber;
            this.email = email;
            this.userId = userId;
        }

        boolean isNew() {
            return userId == null;
        }
    }

    private record Lookups(Map<String, User> existing, Map<String, Long> usernameOwners,
                           Map<String, Long> employeeCodeOwners, Map<String, Role> roles,
                           Map<String, Department> departments) {
    }

    private static final class ValidationResult {
        private UserImportFileReader.ReadSummary summary;
        private Lookups lookups;
        private int totalCount;
        private int validCount;
        private final List<Plan> plans = new ArrayList<>();
        private final List<RowError> rowErrors = new ArrayList<>();
    }

    public ImportResult importFile(MultipartFile file) {
        ImportResult result = new ImportResult();
        ValidationResult validation;
        try {
            validation = validate(file);
        } catch (Exception e) {
            result.setRolledBack(true);
            result.setFailureCount(1);
            result.getErrors().add(new RowError(1, "The file could not be read: " + rootMessage(e)));
            return result;
        }

        result.setTotalCount(validation.totalCount);
        result.getErrors().addAll(validation.rowErrors);
        if (validation.summary.possibleOmittedData()) {
            result.getErrors().add(new RowError(validation.summary.lastReadRow(),
                    "The file may contain data beyond the blank-row stopping point; remove blank gaps and upload again"));
        }
        if (!result.getErrors().isEmpty()) {
            result.setSuccessCount(0);
            result.setFailureCount(result.getErrors().size());
            result.setRolledBack(true);
            return result;
        }

        assignStudentCodes(validation.plans, validation.lookups.existing());
        hashPasswords(validation.plans);

        try {
            new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                Map<Long, User> managedExisting = loadManagedExisting(validation.plans);
                for (Plan plan : validation.plans) {
                    try {
                        save(plan, managedExisting);
                    } catch (Exception e) {
                        throw new RowPersistenceException(plan.rowNumber, e);
                    }
                }
            });
        } catch (RowPersistenceException e) {
            result.setSuccessCount(0);
            result.setFailureCount(1);
            result.setRolledBack(true);
            result.getErrors().add(new RowError(e.rowNumber, rootMessage(e.getCause())));
            return result;
        } catch (RuntimeException e) {
            result.setSuccessCount(0);
            result.setFailureCount(1);
            result.setRolledBack(true);
            result.getErrors().add(new RowError(1, rootMessage(e)));
            return result;
        }

        result.setSuccessCount(validation.plans.size());
        result.setFailureCount(0);
        return result;
    }

    private ValidationResult validate(MultipartFile file) {
        UserImportCatalog.EntityCatalog entityCatalog = importCatalog.loadEntityCatalog();
        Set<String> emails = new LinkedHashSet<>();
        Set<String> usernames = new LinkedHashSet<>();
        Set<String> employeeCodes = new LinkedHashSet<>();
        UserImportFileReader.ReadSummary firstPass = read(file, row -> {
            addLookupValue(emails, value(row.values(), "Email"), 100, true);
            addLookupValue(usernames, value(row.values(), "Username"), 50, false);
            addLookupValue(employeeCodes, value(row.values(), "Employee Code"), 50, false);
        });

        Lookups lookups = new Lookups(
                loadExisting(emails),
                loadOwners(usernames, userRepository::findUsernameOwners),
                loadOwners(employeeCodes, userRepository::findEmployeeCodeOwners),
                entityCatalog.rolesByName(),
                entityCatalog.departmentsByCode());

        ValidationResult result = new ValidationResult();
        result.lookups = lookups;
        Map<String, Integer> emailRows = new HashMap<>();
        Map<String, Integer> usernameRows = new HashMap<>();
        Map<String, Integer> employeeCodeRows = new HashMap<>();
        boolean canCreate = hasAuthority("USER_CREATE");
        boolean canUpdate = hasAuthority("USER_UPDATE");

        UserImportFileReader.ReadSummary secondPass = read(file, dataRow -> {
            Map<String, String> row = dataRow.values();
            result.totalCount++;
            List<String> problems = new ArrayList<>();
            Plan plan = prepare(row, dataRow.rowNumber(), lookups.existing(),
                    lookups.roles(), lookups.departments(),
                    emailRows, lookups.usernameOwners(), lookups.employeeCodeOwners(),
                    usernameRows, employeeCodeRows, canCreate, canUpdate, problems);
            boolean valid = problems.isEmpty() && plan != null;
            if (valid) {
                result.validCount++;
                result.plans.add(plan);
            } else {
                result.rowErrors.add(new RowError(dataRow.rowNumber(), String.join("; ", problems)));
            }
        });
        if (firstPass.dataRows() != secondPass.dataRows()
                || firstPass.lastReadRow() != secondPass.lastReadRow()) {
            throw new IllegalStateException("The uploaded file changed while it was being validated");
        }
        result.summary = secondPass;
        return result;
    }

    private UserImportFileReader.ReadSummary read(
            MultipartFile file,
            java.util.function.Consumer<UserImportFileReader.DataRow> consumer) {
        boolean[] hasHeader = {false};
        try (InputStream input = file.getInputStream()) {
            UserImportFileReader.ReadSummary summary = fileReader.read(
                    file.getOriginalFilename(), file.getSize(), input,
                    headers -> hasHeader[0] = !headers.isEmpty(), consumer);
            if (!hasHeader[0]) {
                throw new IllegalArgumentException("The file must contain a header row");
            }
            return summary;
        } catch (IOException e) {
            throw new IllegalArgumentException("The uploaded file could not be read", e);
        }
    }

    private Map<String, User> loadExisting(Set<String> emails) {
        Map<String, User> existing = new HashMap<>();
        List<String> all = new ArrayList<>(emails);
        for (int from = 0; from < all.size(); from += 500) {
            List<String> chunk = new ArrayList<>(all.subList(from, Math.min(from + 500, all.size())));
            for (User user : userRepository.findAllByEmailLowerIn(chunk)) {
                existing.put(user.getEmail().toLowerCase(Locale.ROOT), user);
            }
        }
        return existing;
    }

    private Map<String, Long> loadOwners(Set<String> values,
                                         Function<List<String>, List<Object[]>> query) {
        List<String> all = new ArrayList<>(values);
        Map<String, Long> owners = new HashMap<>();
        for (int from = 0; from < all.size(); from += 500) {
            List<String> chunk = new ArrayList<>(all.subList(from, Math.min(from + 500, all.size())));
            for (Object[] pair : query.apply(chunk)) {
                owners.put((String) pair[0], ((Number) pair[1]).longValue());
            }
        }
        return owners;
    }

    private Map<Long, User> loadManagedExisting(List<Plan> plans) {
        List<Long> ids = plans.stream().filter(plan -> !plan.isNew())
                .map(plan -> plan.userId).distinct().toList();
        Map<Long, User> managed = new HashMap<>();
        for (int from = 0; from < ids.size(); from += 500) {
            List<Long> chunk = ids.subList(from, Math.min(from + 500, ids.size()));
            for (User user : userRepository.findAllByIdInWithRelations(chunk)) {
                managed.put(user.getId(), user);
            }
        }
        return managed;
    }

    private static void addLookupValue(Set<String> values, String value, int maxLength,
                                       boolean validateEmail) {
        if (value == null || value.length() > maxLength
                || (validateEmail && !EMAIL_PATTERN.matcher(value).matches())) {
            return;
        }
        values.add(value.toLowerCase(Locale.ROOT));
    }

    // ------------------------------------------------------------------ checking a row

    private Plan prepare(Map<String, String> row, int rowNumber, Map<String, User> existing,
                         Map<String, Role> roleCache, Map<String, Department> departmentCache,
                         Map<String, Integer> emailRows,
                         Map<String, Long> usernameOwners, Map<String, Long> employeeCodeOwners,
                         Map<String, Integer> usernameRows, Map<String, Integer> employeeCodeRows,
                         boolean canCreate, boolean canUpdate,
                         List<String> problems) {

        String email = value(row, "Email");
        if (email == null) {
            problems.add("Missing: Email");
            return null;
        }
        if (email.length() > 100 || !EMAIL_PATTERN.matcher(email).matches()) {
            problems.add("Email is invalid");
            return null;
        }

        String key = email.toLowerCase(Locale.ROOT);
        Integer firstRow = emailRows.putIfAbsent(key, rowNumber);
        if (firstRow != null) {
            problems.add("Duplicate email in the file: " + email + " is already used in row " + firstRow);
            return null;
        }

        User current = existing.get(key);
        boolean created = current == null;

        if (created && !canCreate) {
            problems.add("You do not have permission to create accounts");
        }
        if (!created && !canUpdate) {
            problems.add("You do not have permission to update an existing account");
        }

        Plan plan = new Plan(rowNumber, email, created ? null : current.getId());

        plan.firstName = value(row, "First Name");
        if (plan.firstName == null && created) {
            problems.add("Missing: First Name");
        } else if (plan.firstName != null && plan.firstName.length() > 100) {
            problems.add("First Name must not exceed 100 characters");
        }

        plan.lastName = value(row, "Last Name");
        if (plan.lastName != null && plan.lastName.length() > 100) {
            problems.add("Last Name must not exceed 100 characters");
        }

        String phone = value(row, "Phone");
        if (phone != null) {
            plan.phone = phone.replaceAll("[\\s.\\-]", "");
            if (!PHONE_PATTERN.matcher(plan.phone).matches()) {
                problems.add("Phone number is invalid");
            }
        }

        plan.description = value(row, "Description");
        if (plan.description != null && plan.description.length() > 500) {
            problems.add("Description must not exceed 500 characters");
        }

        plan.username = value(row, "Username");
        if (plan.username != null) {
            if (!USERNAME_PATTERN.matcher(plan.username).matches()) {
                problems.add("Username must be 3-50 characters: letters, digits, '.', '_' or '-'");
            } else {
                String usernameKey = plan.username.toLowerCase(Locale.ROOT);
                Long owner = usernameOwners.get(usernameKey);
                if (owner != null && (created || !owner.equals(current.getId()))) {
                    problems.add("Username is already in use");
                } else {
                    Integer firstUsernameRow = usernameRows.putIfAbsent(usernameKey, rowNumber);
                    if (firstUsernameRow != null) {
                        problems.add("Duplicate username in the file: " + plan.username
                                + " is already used in row " + firstUsernameRow);
                    }
                }
            }
        }

        plan.employeeCode = value(row, "Employee Code");
        if (plan.employeeCode != null) {
            if (plan.employeeCode.length() > 50) {
                problems.add("Employee code must not exceed 50 characters");
            } else {
                String codeKey = plan.employeeCode.toLowerCase(Locale.ROOT);
                Long owner = employeeCodeOwners.get(codeKey);
                if (owner != null && (created || !owner.equals(current.getId()))) {
                    problems.add("Employee code is already in use");
                } else {
                    Integer firstCodeRow = employeeCodeRows.putIfAbsent(codeKey, rowNumber);
                    if (firstCodeRow != null) {
                        problems.add("Duplicate employee code in the file: " + plan.employeeCode
                                + " is already used in row " + firstCodeRow);
                    }
                }
            }
        }

        String birthText = value(row, "Date of Birth");
        if (birthText == null) {
            if (created) {
                problems.add("Date of Birth is required");
            }
        } else {
            plan.dateOfBirth = parseBirthDate(birthText, problems);
        }

        String genderText = value(row, "Gender");
        if (genderText == null) {
            if (created) {
                problems.add("Gender is required");
            }
        } else {
            try {
                plan.gender = Gender.valueOf(genderText.toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                problems.add("Gender must be Male, Female or Other");
            }
        }

        String roleText = value(row, "Roles");
        boolean roleNotFound = false;
        if (roleText != null) {
            plan.roles = new LinkedHashSet<>();
            for (String name : split(roleText)) {
                Role role = roleCache.get(name.toLowerCase(Locale.ROOT));
                if (role == null) {
                    problems.add("Not found: name = '" + name + "'");
                    roleNotFound = true;
                } else {
                    plan.roles.add(role);
                }
            }
        }
        if (created && !roleNotFound && (plan.roles == null || plan.roles.isEmpty())) {
            problems.add("At least one role is required (Roles column)");
        }
        if (plan.roles != null && !roleNotFound) {
            String effectiveEmployeeCode = plan.employeeCode != null
                    ? plan.employeeCode
                    : (created ? null : current.getEmployeeCode());
            if (UserAccountRules.hasNonStudentRole(plan.roles)
                    && (effectiveEmployeeCode == null || effectiveEmployeeCode.isBlank())) {
                problems.add("Employee Code is required for roles other than STUDENT");
            }
        }

        String departmentText = value(row, "Departments");
        if (departmentText != null) {
            plan.departments = new LinkedHashSet<>();
            for (String code : split(departmentText)) {
                Department department = departmentCache.get(code.toLowerCase(Locale.ROOT));
                if (department == null) {
                    problems.add("Not found: code = '" + code + "'");
                } else {
                    plan.departments.add(department);
                }
            }
        }

        String password = value(row, "Password");
        if (password != null) {
            String weak = PasswordPolicy.validate(password);
            if (weak != null) {
                problems.add(weak);
            } else {
                plan.password = password;
            }
        } else if (created && plan.dateOfBirth != null) {
            plan.password = InitialPassword.from(email, plan.dateOfBirth);
            plan.initialPassword = true;
        }

        return plan;
    }

    private LocalDate parseBirthDate(String text, List<String> problems) {
        var matcher = DATE_PATTERN.matcher(text);
        if (!matcher.matches()) {
            problems.add("Date of Birth must be in the format yyyy-MM-dd, for example 2000-01-31");
            return null;
        }
        try {
            LocalDate date = LocalDate.of(Integer.parseInt(matcher.group(1)),
                    Integer.parseInt(matcher.group(2)), Integer.parseInt(matcher.group(3)));
            if (date.isAfter(LocalDate.now())) {
                problems.add("Date of Birth cannot be in the future");
                return null;
            }
            if (date.isBefore(UserAccountRules.EARLIEST_BIRTH_DATE)) {
                problems.add("Date of Birth cannot be before 1900");
                return null;
            }
            return date;
        } catch (DateTimeException e) {
            problems.add("Date of Birth must be in the format yyyy-MM-dd, for example 2000-01-31");
            return null;
        }
    }

    // ------------------------------------------------------------------ saving

    /** Hashing is slow on purpose, so all the passwords of the file are hashed at once on every processor. */
    private void hashPasswords(List<Plan> plans) {
        List<Plan> withPassword = plans.stream().filter(p -> p.password != null).toList();
        List<String> hashes = IntStream.range(0, withPassword.size())
                .parallel()
                .mapToObj(i -> {
                    Plan plan = withPassword.get(i);
                    return (plan.initialPassword ? INITIAL_PASSWORD_ENCODER : passwordEncoder).encode(plan.password);
                })
                .toList();
        for (int i = 0; i < withPassword.size(); i++) {
            withPassword.get(i).passwordHash = hashes.get(i);
        }
    }

    private User save(Plan plan, Map<Long, User> managedExisting) {
        User user = plan.isNew()
                ? User.builder().email(plan.email).build()
                : managedExisting.get(plan.userId);
        if (user == null) {
            throw new IllegalStateException("The existing account could not be loaded for update");
        }

        if (plan.firstName != null) user.setFirstName(plan.firstName);
        if (plan.lastName != null) user.setLastName(plan.lastName);
        if (plan.phone != null) user.setPhone(plan.phone);
        if (plan.description != null) user.setDescription(plan.description);
        if (plan.username != null) user.setUsername(plan.username);
        if (plan.employeeCode != null) user.setEmployeeCode(plan.employeeCode);
        if (plan.dateOfBirth != null) user.setDateOfBirth(plan.dateOfBirth);
        if (plan.gender != null) user.setGender(plan.gender.name());
        if (plan.roles != null) {
            user.getRoles().clear();
            user.getRoles().addAll(plan.roles);
            if (UserAccountRules.hasStudentRole(user.getRoles())) {
                if (plan.userCode != null && (user.getUserCode() == null || user.getUserCode().isBlank())) {
                    user.setUserCode(plan.userCode);
                } else {
                    studentUserCodeGenerator.assignIfMissing(user);
                }
            }
        }
        if (plan.departments != null) {
            user.getDepartments().clear();
            user.getDepartments().addAll(plan.departments);
        }
        if (plan.passwordHash != null) {
            user.setPasswordHash(plan.passwordHash);
            // A generated first password must be replaced at the first sign-in; one the admin typed need not be.
            user.setMustChangePassword(plan.initialPassword);
        }

        if (plan.isNew()) {
            user.setLocked(false);
            user.setIsActive(true);
        }

        if (user.getTenantId() == null) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof com.example.starter_project_2025.security.UserPrincipal principal) {
                user.setTenantId(principal.getTenantId());
            }
        }

        User saved = userRepository.save(user);

        // A changed password ends the old sign-ins of that person.
        if (!plan.isNew() && plan.passwordHash != null) {
            refreshTokenService.revokeAllRefreshTokens(saved.getId());
        }
        return saved;
    }

    // ------------------------------------------------------------------ helpers

    /**
     * Student codes for all the new students (and existing ones without a code) of the file, generated together
     * so that the database is asked once per 500 codes instead of several times per account.
     */
    private void assignStudentCodes(List<Plan> plans, Map<String, User> existing) {
        List<Plan> needing = new ArrayList<>();
        for (Plan plan : plans) {
            if (plan.roles == null || !UserAccountRules.hasStudentRole(plan.roles)) {
                continue;
            }
            User current = plan.isNew() ? null : existing.get(plan.email.toLowerCase(Locale.ROOT));
            boolean hasCode = current != null && current.getUserCode() != null && !current.getUserCode().isBlank();
            if (!hasCode) {
                needing.add(plan);
            }
        }
        if (needing.isEmpty()) {
            return;
        }
        List<String> codes = studentUserCodeGenerator.generateUnique(needing.size());
        for (int i = 0; i < needing.size(); i++) {
            needing.get(i).userCode = codes.get(i);
        }
    }

    private static String value(Map<String, String> row, String column) {
        String raw = row.get(column);
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static List<String> split(String text) {
        List<String> parts = new ArrayList<>();
        for (String part : text.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                parts.add(trimmed);
            }
        }
        return parts;
    }

    private static boolean hasAuthority(String authority) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null) {
            return true;
        }
        for (GrantedAuthority granted : authentication.getAuthorities()) {
            if (authority.equals(granted.getAuthority()) || "ROLE_ADMIN".equals(granted.getAuthority())) {
                return true;
            }
        }
        return false;
    }

    private static String rootMessage(Throwable throwable) {
        Throwable root = throwable;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        String message = root.getMessage();
        if (message == null || message.isBlank()) {
            message = throwable.getMessage();
        }
        if (message == null || message.isBlank()) {
            return throwable.getClass().getSimpleName();
        }
        return message.length() > MAX_MESSAGE_LENGTH ? message.substring(0, MAX_MESSAGE_LENGTH) + "..." : message;
    }

    /** Carries the row number of the row that could not be stored, so the transaction can roll back. */
    private static final class RowPersistenceException extends RuntimeException {
        final int rowNumber;

        RowPersistenceException(int rowNumber, Throwable cause) {
            super(cause);
            this.rowNumber = rowNumber;
        }
    }
}
