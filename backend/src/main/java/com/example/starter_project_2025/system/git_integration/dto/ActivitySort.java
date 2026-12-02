package com.example.starter_project_2025.system.git_integration.dto;

/**
 * WS-GH-03: order of a commit or pull request list. {@code UPDATED} (pull requests only, their default) is
 * the most recently updated first; {@code NEWEST}/{@code OLDEST} follow the commit date or the PR creation date.
 */
public enum ActivitySort { UPDATED, NEWEST, OLDEST }
