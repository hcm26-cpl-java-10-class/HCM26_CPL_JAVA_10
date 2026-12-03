package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

/**
 * Registers the standalone "Live Interviews" item under the Assessment Management sidebar group.
 */
@ResourceMenu(
        title = "Live Interviews",
        group = "Assessment Management",
        icon = "video",
        url = "/interviews",
        order = 6,
        permission = "EXAM_UPDATE"
)
public class ExamInterviewMenuRegistration {
}
