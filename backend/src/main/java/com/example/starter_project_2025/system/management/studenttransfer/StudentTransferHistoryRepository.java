package com.example.starter_project_2025.system.management.studenttransfer;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StudentTransferHistoryRepository extends JpaRepository<StudentTransferHistory, Long> {
    List<StudentTransferHistory> findByTransfer_IdOrderByActionDateAscIdAsc(Long transferId);
    long deleteByTransfer_Student_Id(Long studentId);
}
