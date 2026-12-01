package com.devflow.api;

import com.devflow.entity.Notification;
import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.UserStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.repository.NotificationRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.security.AppUserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SecurityHardeningIntegrationTest {

    private static final String PASSWORD = "Str0ng!Passw0rd";
    private static final String NEW_PASSWORD = "N3w!Passw0rd";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WorkspaceRepository workspaceRepository;

    @Autowired
    private WorkspaceMemberRepository memberRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private User owner;
    private User developer;
    private User outsider;
    private Workspace workspace;
    private Project project;

    @BeforeEach
    void setUp() {
        owner = createUser("hardening-owner@test.local", "Hardening Owner");
        developer = createUser("hardening-dev@test.local", "Hardening Developer");
        outsider = createUser("hardening-outsider@test.local", "Hardening Outsider");

        workspace = new Workspace();
        workspace.setName("Hardening");
        workspace.setSlug("hardening");
        workspace.setOwner(owner);
        workspaceRepository.saveAndFlush(workspace);

        member(workspace, owner, WorkspaceRole.WORKSPACE_OWNER);
        member(workspace, developer, WorkspaceRole.DEVELOPER);

        project = new Project();
        project.setWorkspace(workspace);
        project.setKey("HARD");
        project.setName("Hardening project");
        project.setStatus(ProjectStatus.ACTIVE);
        project.setOwner(owner);
        projectRepository.saveAndFlush(project);
    }

    @Test
    void apiResponsesCarryDefenceInDepthHeaders() throws Exception {
        mvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Permissions-Policy", "camera=(), microphone=(), geolocation=()"))
                .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test
    void corsAllowsOnlyTheConfiguredOrigin() throws Exception {
        mvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173"));

        mvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "https://evil.example")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden());
    }

    @Test
    void mutatingRequestWithoutCsrfTokenIsRejected() throws Exception {
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"hardening-owner@test.local","password":"%s"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isForbidden());
    }

    @Test
    void oversizedLoginEmailIsRejectedBeforeAuthentication() throws Exception {
        String oversized = "a".repeat(300) + "@example.com";
        mvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(oversized, PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void untrustedRequestIdIsNotReflectedIntoLogsOrResponses() throws Exception {
        MvcResult result = mvc.perform(get("/api/auth/csrf").header("X-Request-Id", "bad id with spaces"))
                .andExpect(status().isOk())
                .andReturn();

        String header = result.getResponse().getHeader("X-Request-Id");
        assertThat(header).isNotEqualTo("bad id with spaces");
        assertThat(header).matches("[A-Za-z0-9._-]{1,64}");
    }

    @Test
    void developerCannotChangeAnotherMembersRole() throws Exception {
        mvc.perform(patch("/api/workspaces/{workspaceId}/members/{userId}",
                        workspace.getId(), owner.getId())
                        .with(user(new AppUserPrincipal(developer)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"PROJECT_MANAGER\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void anotherUserCannotMarkSomeoneElsesNotificationAsRead() throws Exception {
        Notification notification = new Notification();
        notification.setUser(owner);
        notification.setWorkspace(workspace);
        notification.setType(NotificationType.SYSTEM);
        notification.setTitle("Private notification");
        notificationRepository.saveAndFlush(notification);

        mvc.perform(post("/api/notifications/{id}/read", notification.getId())
                        .with(user(new AppUserPrincipal(outsider)))
                        .with(csrf()))
                .andExpect(status().isNotFound());
    }

    @Test
    void archivedTaskRejectsFurtherStatusChanges() throws Exception {
        Task task = new Task();
        task.setProject(project);
        task.setNumber(1);
        task.setTaskKey("HARD-1");
        task.setTitle("Archived task");
        task.setStatus(TaskStatus.TODO);
        task.setPriority(TaskPriority.MEDIUM);
        task.setReporter(owner);
        taskRepository.saveAndFlush(task);

        mvc.perform(post("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/archive",
                        workspace.getId(), project.getId(), task.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf()))
                .andExpect(status().isNoContent());

        Task archived = taskRepository.findById(task.getId()).orElseThrow();
        mvc.perform(patch("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/status",
                        workspace.getId(), project.getId(), task.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"IN_PROGRESS","version":%d}
                                """.formatted(archived.getVersion())))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("BUSINESS_RULE"));
    }

    @Test
    void passwordChangeInvalidatesTheExistingSession() throws Exception {
        MvcResult login = mvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"hardening-owner@test.local","password":"%s"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        assertThat(session).isNotNull();

        mvc.perform(post("/api/auth/password")
                        .session(session)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword":"%s","newPassword":"%s","confirmPassword":"%s"}
                                """.formatted(PASSWORD, NEW_PASSWORD, NEW_PASSWORD)))
                .andExpect(status().isOk());

        mvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isUnauthorized());
    }

    private User createUser(String email, String displayName) {
        User user = new User();
        user.setEmail(email);
        user.setDisplayName(displayName);
        user.setPasswordHash(passwordEncoder.encode(PASSWORD));
        user.setStatus(UserStatus.ACTIVE);
        return userRepository.saveAndFlush(user);
    }

    private void member(Workspace target, User user, WorkspaceRole role) {
        WorkspaceMember membership = new WorkspaceMember();
        membership.setWorkspace(target);
        membership.setUser(user);
        membership.setRole(role);
        memberRepository.saveAndFlush(membership);
    }
}
