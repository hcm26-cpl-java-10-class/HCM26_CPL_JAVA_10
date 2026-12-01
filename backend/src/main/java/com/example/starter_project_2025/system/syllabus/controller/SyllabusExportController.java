package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.base.dataio.common.FileFormat;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.importexport.SyllabusExportService;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;

@RestController
@RequestMapping("/api/syllabuses")
@RequiredArgsConstructor
public class SyllabusExportController {
    private final SyllabusExportService service;

    @GetMapping("/export")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public void export(@RequestParam(defaultValue = "EXCEL") FileFormat format,
                       @RequestParam(defaultValue = "") String search,
                       @RequestParam(required = false) SyllabusStatus status,
                       HttpServletResponse response) throws IOException {
        service.export(format, search, status, response);
    }
}
