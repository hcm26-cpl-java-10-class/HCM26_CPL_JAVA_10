package com.example.starter_project_2025.system.demo.session;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface SessionRepository extends BaseCrudRepository<Session,Long> {

    List<Session> findByClassId(Long classId);

    @Query("""
            select distinct s.classId from Session s
            where s.isActive = true
              and s.status <> com.example.starter_project_2025.system.demo.session.Session.SessionStatus.CANCELLED
              and s.classId in :classIds
              and s.contextSource = com.example.starter_project_2025.system.demo.session.Session.ContextSource.INTERNAL
            """)
    List<Long> findClassIdsWithActiveSessions(@Param("classIds") java.util.Collection<Long> classIds);

    List<Session> findByIsActiveTrueAndStatusAndStartTimeBetweenOrderByStartTimeAsc(
            Session.SessionStatus status,
            LocalDateTime from,
            LocalDateTime to
    );

    @Query("""
            select s from Session s where s.classId = :classId and
            s.contextSource = com.example.starter_project_2025.system.demo.session.Session.ContextSource.INTERNAL
            """)
    List<Session> findInternalByClassId(@Param("classId") Long classId);

    boolean existsByTopicId(Long topicId);

    /**
     * Active, non-cancelled sessions whose time range overlaps [start, end) and that belong to the
     * same class or are taught by the same trainer. Adjacent ranges (end == other start) do not overlap.
     */
    @Query("""
            select s from Session s
            where s.isActive = true
              and s.status <> :cancelled
              and s.id <> :excludeId
              and s.startTime < :end
              and s.endTime > :start
              and (s.classId = :classId or s.trainerId = :trainerId)
              and (s.contextSource is null or :contextSource is null or s.contextSource = :contextSource)
            order by s.startTime
            """)
    List<Session> findOverlappingForClassOrTrainer(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            @Param("classId") Long classId,
            @Param("trainerId") Long trainerId,
            @Param("excludeId") Long excludeId,
            @Param("contextSource") Session.ContextSource contextSource,
            @Param("cancelled") Session.SessionStatus cancelled);

    /** Same overlap rule, restricted to sessions held in the given room (case-insensitive). */
    @Query("""
            select s from Session s
            where s.isActive = true
              and s.status <> :cancelled
              and s.id <> :excludeId
              and s.startTime < :end
              and s.endTime > :start
              and lower(s.location) = lower(:location)
            order by s.startTime
            """)
    List<Session> findOverlappingAtLocation(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            @Param("location") String location,
            @Param("excludeId") Long excludeId,
            @Param("cancelled") Session.SessionStatus cancelled);
}
