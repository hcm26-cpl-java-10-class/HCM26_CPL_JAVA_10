package com.example.starter_project_2025.system.rbac.user;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class StudentUserCodeGenerator {
    private static final int MIN_SUFFIX = 100_000;
    private static final int SUFFIX_RANGE = 900_000;
    private static final int MAX_ATTEMPTS = 100;
    private static final String PREFIX = "SE";

    private final UserRepository users;
    private final SecureRandom random = new SecureRandom();

    /**
     * {@code count} different unused student codes, checking the database once per 500 candidates
     * instead of once per code (used by the import, which needs thousands at a time).
     */
    public List<String> generateUnique(int count) {
        if (count > SUFFIX_RANGE) {
            throw new IllegalStateException("Cannot generate " + count + " unique student user codes");
        }
        List<String> result = new ArrayList<>(count);
        Set<String> tried = new HashSet<>();
        int rounds = 0;
        while (result.size() < count) {
            int missing = count - result.size();
            if (++rounds > MAX_ATTEMPTS || tried.size() + missing > SUFFIX_RANGE) {
                throw new IllegalStateException("Could not generate unique student user codes");
            }
            Set<String> candidates = new LinkedHashSet<>();
            while (candidates.size() < missing) {
                String code = PREFIX + (MIN_SUFFIX + random.nextInt(SUFFIX_RANGE));
                if (!tried.contains(code)) {
                    candidates.add(code);
                }
            }
            tried.addAll(candidates);

            List<String> list = new ArrayList<>(candidates);
            Set<String> taken = new HashSet<>();
            for (int from = 0; from < list.size(); from += 500) {
                taken.addAll(users.findExistingUserCodes(list.subList(from, Math.min(from + 500, list.size()))));
            }
            for (String code : list) {
                if (!taken.contains(code)) {
                    result.add(code);
                }
            }
        }
        return result;
    }

    public boolean assignIfMissing(User user) {
        if (user.getUserCode() != null && !user.getUserCode().isBlank()) return false;

        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            String code = PREFIX + (MIN_SUFFIX + random.nextInt(SUFFIX_RANGE));
            if (!users.existsByUserCode(code)) {
                user.setUserCode(code);
                return true;
            }
        }
        throw new IllegalStateException("Could not generate a unique student user code after 100 attempts");
    }
}
