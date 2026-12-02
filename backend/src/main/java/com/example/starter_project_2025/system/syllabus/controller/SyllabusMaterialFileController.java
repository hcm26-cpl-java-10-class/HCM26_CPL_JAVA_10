package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusMaterialFileResponses.UploadResponse;
import com.example.starter_project_2025.system.syllabus.service.SyllabusMaterialDeliveryService;
import com.example.starter_project_2025.system.syllabus.storage.SyllabusMaterialArchiveService;
import com.example.starter_project_2025.system.syllabus.storage.SyllabusMaterialFileService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.io.IOException;

@RestController
@RequiredArgsConstructor
public class SyllabusMaterialFileController {
    private final SyllabusMaterialFileService files;
    private final SyllabusMaterialDeliveryService delivery;

    @PostMapping(value = "/api/syllabuses/{syllabusId}/material-files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE') or hasAuthority('SYLLABUS_UPDATE')")
    public UploadResponse upload(@PathVariable Long syllabusId, @RequestParam("file") MultipartFile file) {
        SyllabusMaterialFileService.UploadedFile saved = files.upload(syllabusId, file);
        String url = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path(SyllabusMaterialFileService.resourcePath(syllabusId, saved.key()))
                .toUriString();
        return new UploadResponse(url, saved.originalName());
    }

    @GetMapping("/api/syllabuses/{syllabusId}/material-files/{fileKey}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public ResponseEntity<byte[]> adminFile(@PathVariable Long syllabusId, @PathVariable String fileKey) throws IOException {
        // Authorized editors can preview their Draft files; Student endpoint still checks Published + Active.
        byte[] bytes = delivery.readAdmin(syllabusId, fileKey);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(files.displayFileName(fileKey), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .body(bytes);
    }

    @GetMapping("/api/student/syllabuses/{syllabusId}/material-files/{fileKey}")
    @PreAuthorize("hasAuthority('COURSE_READ') or hasAuthority('SYLLABUS_READ')")
    public ResponseEntity<byte[]> file(@PathVariable Long syllabusId, @PathVariable String fileKey) throws IOException {
        byte[] bytes = delivery.readStudent(syllabusId, fileKey);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(files.displayFileName(fileKey), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .body(bytes);
    }

    @GetMapping(value = "/api/student/syllabuses/{syllabusId}/materials.zip", produces = "application/zip")
    @PreAuthorize("hasAuthority('COURSE_READ') or hasAuthority('SYLLABUS_READ')")
    public ResponseEntity<byte[]> archive(@PathVariable Long syllabusId) throws IOException {
        SyllabusMaterialArchiveService.Export result = delivery.exportStudent(syllabusId);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(result.fileName(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .body(result.bytes());
    }
}
