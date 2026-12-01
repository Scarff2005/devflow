package com.devflow.api;

import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.UserStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.security.AppUserPrincipal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class TaskWorkflowIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper objectMapper;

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
    private PasswordEncoder passwordEncoder;

    private User owner;
    private Workspace workspace;
    private Project project;

    @BeforeEach
    void setUp() {
        owner = new User();
        owner.setEmail("workflow@test.local");
        owner.setDisplayName("Workflow Owner");
        owner.setPasswordHash(passwordEncoder.encode("Str0ng!Passw0rd"));
        owner.setStatus(UserStatus.ACTIVE);
        userRepository.saveAndFlush(owner);

        workspace = new Workspace();
        workspace.setName("Workflow Workspace");
        workspace.setSlug("workflow");
        workspace.setOwner(owner);
        workspaceRepository.saveAndFlush(workspace);

        WorkspaceMember membership = new WorkspaceMember();
        membership.setWorkspace(workspace);
        membership.setUser(owner);
        membership.setRole(WorkspaceRole.WORKSPACE_OWNER);
        memberRepository.saveAndFlush(membership);

        project = new Project();
        project.setWorkspace(workspace);
        project.setKey("WF");
        project.setName("Workflow project");
        project.setStatus(ProjectStatus.ACTIVE);
        project.setOwner(owner);
        projectRepository.saveAndFlush(project);
    }

    @Test
    void createPersistsDueDateAndAllocatesTheProjectKey() throws Exception {
        String body = """
                {"title":"Add audit export","description":"Export the audit trail.",
                 "priority":"HIGH","dueDate":"2026-12-31","labelIds":[]}
                """;

        mvc.perform(post("/api/workspaces/{workspaceId}/projects/{projectId}/tasks",
                        workspace.getId(), project.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.key").value("WF-1"))
                .andExpect(jsonPath("$.status").value("BACKLOG"))
                .andExpect(jsonPath("$.dueDate").value("2026-12-31"))
                .andExpect(jsonPath("$.version").value(0));

        Task persisted = taskRepository.findAllByProjectIdAndArchivedFalseOrderByNumberDesc(project.getId()).getFirst();
        assertThat(persisted.getDueDate()).hasToString("2026-12-31");
    }

    @Test
    void invalidWorkflowTransitionIsRejected() throws Exception {
        Task task = task(TaskStatus.TODO);

        mvc.perform(patch("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/status",
                        workspace.getId(), project.getId(), task.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"DONE","version":0}
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("BUSINESS_RULE"))
                .andExpect(jsonPath("$.message").value("Cannot move a task from TODO to DONE."));

        Task unchanged = taskRepository.findById(task.getId()).orElseThrow();
        assertThat(unchanged.getStatus()).isEqualTo(TaskStatus.TODO);
    }

    @Test
    void staleVersionIsRejectedWithConflict() throws Exception {
        Task task = task(TaskStatus.TODO);

        mvc.perform(patch("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/status",
                        workspace.getId(), project.getId(), task.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"IN_PROGRESS","version":99}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void validWorkflowMovesThroughReviewAndRecordsCompletion() throws Exception {
        Task task = task(TaskStatus.TODO);

        move(task, "IN_PROGRESS", 0)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1));

        move(task, "IN_REVIEW", 1)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(2));

        move(task, "DONE", 2)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.completedAt").exists());
    }

    @Test
    void taskDetailIncludesPersistedDueDate() throws Exception {
        Task task = task(TaskStatus.BACKLOG);
        task.setDueDate(java.time.LocalDate.of(2026, 11, 30));
        taskRepository.saveAndFlush(task);

        mvc.perform(get("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}",
                        workspace.getId(), project.getId(), task.getId())
                        .with(user(new AppUserPrincipal(owner))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.task.dueDate").value("2026-11-30"));
    }

    private Task task(TaskStatus status) {
        Task task = new Task();
        task.setProject(project);
        task.setNumber(10);
        task.setTaskKey("WF-" + System.nanoTime());
        task.setTitle("Workflow task");
        task.setStatus(status);
        task.setPriority(TaskPriority.MEDIUM);
        task.setReporter(owner);
        return taskRepository.saveAndFlush(task);
    }

    private org.springframework.test.web.servlet.ResultActions move(Task task, String status, long version) throws Exception {
        return mvc.perform(patch("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/status",
                        workspace.getId(), project.getId(), task.getId())
                .with(user(new AppUserPrincipal(owner)))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"status":"%s","version":%d}
                        """.formatted(status, version)));
    }
}
