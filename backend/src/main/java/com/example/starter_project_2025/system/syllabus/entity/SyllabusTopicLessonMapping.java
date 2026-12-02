package com.example.starter_project_2025.system.syllabus.entity;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.demo.lesson.Lesson;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.proxy.HibernateProxy;

import java.util.Objects;

/** Association value owned by Course. Existing table and column names are preserved. */
@Embeddable
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class SyllabusTopicLessonMapping {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "syllabus_id", nullable = false, foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    private Syllabus syllabus;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "topic_id", nullable = false, foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    private SyllabusTopic topic;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false, foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    private Lesson lesson;

    // Derived accessors preserve the existing DTO and lookup contract, without raw ID fields.
    public Long getSyllabusId() { return identifier(syllabus); }
    public Long getTopicId() { return identifier(topic); }
    public Long getLessonId() { return identifier(lesson); }

    // Existing historical mappings may reference removed Lessons/Topics. Preserve their IDs
    // without loading an absent row. Database FK enforcement requires a separate audited migration.
    private static Long identifier(BaseEntity entity) {
        if (entity instanceof HibernateProxy proxy) {
            return (Long) proxy.getHibernateLazyInitializer().getInternalIdentifier();
        }
        return entity == null ? null : entity.getId();
    }
    @Override
    public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof SyllabusTopicLessonMapping m)) return false;
        return Objects.equals(getSyllabusId(),m.getSyllabusId()) && Objects.equals(getTopicId(),m.getTopicId()) && Objects.equals(getLessonId(),m.getLessonId());
    }
    @Override
    public int hashCode() { return Objects.hash(getSyllabusId(),getTopicId(),getLessonId()); }
}
