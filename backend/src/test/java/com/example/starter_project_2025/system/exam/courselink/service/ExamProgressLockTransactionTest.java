package com.example.starter_project_2025.system.exam.courselink.service;

import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentRepository;
import com.example.starter_project_2025.system.demo.lesson.LessonRepository;
import com.example.starter_project_2025.system.demo.progress.LessonProgressRepository;
import com.example.starter_project_2025.system.exam.core.domain.*;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExamProgressLockTransactionTest {
    @Test void caughtReadOnlyDenialDoesNotPoisonOverviewTransactionAndDirectGuardStillDenies() {
        var manager=new DataSourceTransactionManager(new DriverManagerDataSource("jdbc:h2:mem:assessment-lock-transaction","sa",""));
        var target=new ExamProgressLockService(mock(CourseEnrollmentRepository.class),mock(LessonProgressRepository.class),
                mock(LessonRepository.class),mock(ExamRepository.class),mock(UserRepository.class));
        var factory=new ProxyFactory(target);
        factory.addAdvice(new TransactionInterceptor(manager,new AnnotationTransactionAttributeSource()));
        var guard=(ExamProgressLockService)factory.getProxy();
        Exam exam=new Exam();exam.setCategory(ExamCategory.QUIZ);exam.setCourse(Course.builder().id(1L).build());
        assertThrows(AccessDeniedException.class,()->guard.assertUnlocked(exam,null));
        var overview=new TransactionTemplate(manager);overview.setReadOnly(true);
        assertEquals("blocked",overview.execute(status->{
            assertThrows(AccessDeniedException.class,()->guard.assertUnlocked(exam,null));
            assertFalse(status.isRollbackOnly());return "blocked";
        }));
    }
}
