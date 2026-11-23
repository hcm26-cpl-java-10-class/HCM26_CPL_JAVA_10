package com.example.starter_project_2025.base.dataio.importer.parser;

import java.io.InputStream;
import java.util.List;
import java.util.Map;

public interface FileParser {

    String ROW_NUMBER_KEY = "#row";

    List<Map<String, String>> parse(InputStream inputStream);

    boolean supports(String filename);

    static int rowNumberOf(Map<String, String> row, int fallback) {
        String value = row.get(ROW_NUMBER_KEY);
        if (value == null) {
            return fallback;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
