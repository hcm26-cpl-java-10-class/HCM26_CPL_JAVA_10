package com.example.starter_project_2025.system.management.studenttransfer;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudentTransferRepository extends JpaRepository<StudentTransfer, Long> {
    long deleteByStudent_Id(Long studentId);
    Page<StudentTransfer> findByStudent_IdOrderByCreatedAtDesc(Long studentId, Pageable pageable);
    boolean existsByStudent_IdAndStatus(Long studentId, StudentTransfer.Status status);
    boolean existsByStudent_IdAndStatusAndIdNot(Long studentId, StudentTransfer.Status status, Long transferId);

    @Query("""
            select transfer from StudentTransfer transfer
            where (:status is null or transfer.status = :status)
              and (:search is null or lower(coalesce(transfer.student.firstName, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(transfer.student.lastName, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(transfer.student.email, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(transfer.oldClassName, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(transfer.newClassName, '')) like lower(concat('%', :search, '%')))
            order by transfer.createdAt desc
            """)
    Page<StudentTransfer> search(
            @Param("status") StudentTransfer.Status status,
            @Param("search") String search,
            Pageable pageable
    );
}
