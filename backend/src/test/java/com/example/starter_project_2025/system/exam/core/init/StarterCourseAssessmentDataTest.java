package com.example.starter_project_2025.system.exam.core.init;

import com.example.starter_project_2025.system.demo.course.*;
import com.example.starter_project_2025.system.demo.lesson.*;
import com.example.starter_project_2025.system.demo.section.Section;
import com.example.starter_project_2025.system.exam.core.domain.*;
import com.example.starter_project_2025.system.question.core.domain.*;
import com.example.starter_project_2025.system.rbac.user.User;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class StarterCourseAssessmentDataTest {
    @Test void reusesSixDemoAssessmentsWithWeightsAndPreservesEditsOnRestart() {
        var exams=mock(ExamRepository.class);var courses=mock(CourseRepository.class);
        var lessons=mock(LessonRepository.class);var questions=mock(QuestionRepository.class);
        var initializer=mock(ExamDataInitializer.class,CALLS_REAL_METHODS);
        ReflectionTestUtils.setField(initializer,"examRepository",exams);
        ReflectionTestUtils.setField(initializer,"courseRepository",courses);
        ReflectionTestUtils.setField(initializer,"lessonRepository",lessons);
        ReflectionTestUtils.setField(initializer,"questionRepository",questions);
        var rows=new ArrayList<Exam>();
        String[] titles={"Java Core - Quiz trắc nghiệm 15 phút (mẫu)","Java OOP - Giữa kỳ (mẫu)","Java tổng hợp - Cuối kỳ (mẫu)"};
        ExamCategory[] categories={ExamCategory.QUIZ,ExamCategory.MIDTERM,ExamCategory.FINAL_TEST};
        for(int index=0;index<3;index++) {
            Exam source=new Exam();source.setId((long)index+1);source.setTitle(titles[index]);source.setCategory(categories[index]);
            source.setPassScore(BigDecimal.valueOf(5));source.setDurationMinutes(15*(index+1));source.setIsActive(true);
            Question q=new Question();q.setId((long)index+1);q.setIsActive(true);q.setContent("Existing sample "+index);source.getQuestions().add(q);rows.add(source);
        }
        when(exams.findAll()).thenAnswer(i -> new ArrayList<>(rows));
        when(exams.save(any())).thenAnswer(i -> {Exam exam=i.getArgument(0);if(exam.getId()==null){exam.setId((long)rows.size()+1);rows.add(exam);}return exam;});
        when(questions.save(any())).thenAnswer(i -> {Question q=i.getArgument(0);q.setId(100L+q.getSourceQuestionId());return q;});
        var courseRows=new ArrayList<Course>();
        for(String name:List.of("Human-Centered Interface Design","Machine Learning Workflow Essentials")) {
            Course course=new Course();course.setId((long)courseRows.size()+1);course.setName(name);course.setInstructorUser(User.builder().id(50L).build());courseRows.add(course);
            when(courses.findByName(name)).thenReturn(Optional.of(course));
            var outline=new ArrayList<Lesson>();
            for(int index=0;index<3;index++) {
                Section section=new Section();section.setCourse(course);section.setId(course.getId()*10+(index==2?1:0));section.setOrderIndex(index==2?1:0);
                Lesson lesson=new Lesson();lesson.setId(course.getId()*10+index);lesson.setSection(section);lesson.setOrderIndex(index==0?3:4);
                lesson.setContentType(index==0?LessonContentType.QUIZ:LessonContentType.EXAM);outline.add(lesson);
            }
            when(lessons.findByCourseIdOrdered(course.getId())).thenReturn(outline);
        }
        ReflectionTestUtils.invokeMethod(initializer,"seedNewCourseAssessments");
        assertEquals(9,rows.size());
        for(Course course:courseRows) {
            var added=rows.stream().filter(e -> e.getCourse()==course).toList();assertEquals(3,added.size());
            assertEquals(Set.of(ExamCategory.QUIZ,ExamCategory.MIDTERM,ExamCategory.FINAL_TEST),added.stream().map(Exam::getCategory).collect(java.util.stream.Collectors.toSet()));
            assertEquals(0,BigDecimal.valueOf(100).compareTo(added.stream().map(Exam::getCourseWeight).reduce(BigDecimal.ZERO,BigDecimal::add)));
            assertTrue(CourseAssessmentService.plan(added).ready());
            for(Exam exam:added) {
                int index=Arrays.asList(categories).indexOf(exam.getCategory());
                assertEquals(BigDecimal.valueOf(new int[]{20,30,50}[index]),exam.getCourseWeight());
                assertSame(exam.getLesson().getSection(),exam.getSection());assertTrue(CourseAssessmentService.matches(exam.getLesson(),exam));
                assertEquals(50L,exam.getCreatedBy());assertEquals(ExamStatus.PUBLISHED,exam.getStatus());
                Question copy=exam.getQuestions().iterator().next();Question original=rows.get(index).getQuestions().iterator().next();
                assertNotSame(original,copy);assertEquals(original.getContent(),copy.getContent());assertEquals(original.getId(),copy.getSourceQuestionId());
            }
        }
        Exam edited=rows.get(3);edited.setTitle("User title");edited.setStatus(ExamStatus.DRAFT);edited.setCourseWeight(BigDecimal.valueOf(17));edited.setIsActive(false);
        ReflectionTestUtils.invokeMethod(initializer,"seedNewCourseAssessments");
        assertEquals(9,rows.size());assertEquals("User title",edited.getTitle());assertEquals(ExamStatus.DRAFT,edited.getStatus());assertEquals(BigDecimal.valueOf(17),edited.getCourseWeight());assertFalse(edited.getIsActive());
        rows.subList(0,3).forEach(e -> {assertNull(e.getCourse());assertNull(e.getLesson());assertNull(e.getCourseWeight());});
        verify(questions,times(6)).save(any());
    }
}
