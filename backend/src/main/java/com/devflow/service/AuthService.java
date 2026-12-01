package com.devflow.service;

import com.devflow.dto.AuthDtos;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.UserStatus;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.InvalidCredentialsException;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.security.AppUserPrincipal;
import com.devflow.security.CurrentUser;
import com.devflow.validation.PasswordPolicy;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final AuthenticationManager authenticationManager;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final InvitationService invitationService;
    private final CurrentUser currentUser;
    private final SessionRegistry sessionRegistry;
    private final SecurityContextRepository securityContextRepository = new HttpSessionSecurityContextRepository();

    public AuthService(UserRepository userRepository,
                       WorkspaceMemberRepository workspaceMemberRepository,
                       AuthenticationManager authenticationManager,
                       PasswordEncoder passwordEncoder,
                       AuditService auditService,
                       InvitationService invitationService,
                       CurrentUser currentUser,
                       SessionRegistry sessionRegistry) {
        this.userRepository = userRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.authenticationManager = authenticationManager;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.invitationService = invitationService;
        this.currentUser = currentUser;
        this.sessionRegistry = sessionRegistry;
    }

    @Transactional
    public AuthDtos.CurrentUserResponse register(AuthDtos.RegisterRequest request,
                                                 HttpServletRequest httpRequest,
                                                 HttpServletResponse httpResponse) {
        String email = normalizeEmail(request.email());
        if (!request.password().equals(request.confirmPassword())) {
            throw new BusinessRuleException("Passwords do not match.");
        }
        PasswordPolicy.ensureNotBasedOnEmail(request.password(), email);
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("An account with this email already exists.");
        }

        User user = new User();
        user.setEmail(email);
        user.setDisplayName(request.displayName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(UserStatus.ACTIVE);
        userRepository.save(user);

        if (request.invitationToken() != null && !request.invitationToken().isBlank()) {
            // Runs in the same transaction: a bad invitation rolls back the new user.
            invitationService.acceptForUser(request.invitationToken().trim(), user);
        }

        auditService.record(null, user, "USER_REGISTERED", "Account created for " + email);
        establishSession(httpRequest, httpResponse, new AppUserPrincipal(user));
        return buildCurrentUser(user);
    }

    @Transactional
    public AuthDtos.CurrentUserResponse login(AuthDtos.LoginRequest request,
                                              HttpServletRequest httpRequest,
                                              HttpServletResponse httpResponse) {
        String email = normalizeEmail(request.email());
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.password()));
            AppUserPrincipal principal = (AppUserPrincipal) authentication.getPrincipal();
            User user = userRepository.findById(principal.getId())
                    .orElseThrow(() -> new InvalidCredentialsException("Incorrect email or password."));
            user.setLastLoginAt(Instant.now());
            auditService.record(null, user, "LOGIN_SUCCESS", "Signed in to DevFlow.");
            establishSession(httpRequest, httpResponse, principal);
            return buildCurrentUser(user);
        } catch (AuthenticationException ex) {
            auditService.record(null, null, "LOGIN_FAILED", "Failed sign-in for " + email);
            throw new InvalidCredentialsException("Incorrect email or password.");
        }
    }

    @Transactional(readOnly = true)
    public AuthDtos.CurrentUserResponse me() {
        User user = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new InvalidCredentialsException("Session is no longer valid."));
        return buildCurrentUser(user);
    }

    @Transactional
    public AuthDtos.UserProfile updateProfile(AuthDtos.UpdateProfileRequest request) {
        User user = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new InvalidCredentialsException("Session is no longer valid."));
        user.setDisplayName(request.displayName().trim());
        user.setJobTitle(request.jobTitle() == null || request.jobTitle().isBlank() ? null : request.jobTitle().trim());
        auditService.record(null, user, "PROFILE_UPDATED", "Profile details updated.");
        return AuthDtos.UserProfile.from(user);
    }

    @Transactional
    public void changePassword(AuthDtos.ChangePasswordRequest request) {
        User user = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new InvalidCredentialsException("Session is no longer valid."));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Current password is incorrect.");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new BusinessRuleException("New passwords do not match.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Choose a password you have not used before.");
        }
        PasswordPolicy.ensureNotBasedOnEmail(request.newPassword(), user.getEmail());
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        auditService.record(null, user, "PASSWORD_CHANGED", "Password changed.");
        // A password change is a credential reset: every existing session for
        // this account is invalidated. The SPA signs the user out and asks them
        // to authenticate again with the new password.
        expireSessions(user.getId());
    }

    public void logout(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            sessionRegistry.removeSessionInformation(session.getId());
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        clearCookie(response, "DEVFLOW_SESSION");
        clearCookie(response, "XSRF-TOKEN");
    }

    public AuthDtos.CurrentUserResponse buildCurrentUser(User user) {
        List<AuthDtos.WorkspaceMembership> memberships = workspaceMemberRepository
                .findAllByUserIdOrderByWorkspaceNameAsc(user.getId()).stream()
                .map(this::membership)
                .toList();
        return new AuthDtos.CurrentUserResponse(AuthDtos.UserProfile.from(user), memberships);
    }

    private AuthDtos.WorkspaceMembership membership(WorkspaceMember member) {
        Workspace workspace = member.getWorkspace();
        return new AuthDtos.WorkspaceMembership(workspace.getId(), workspace.getName(),
                workspace.getSlug(), member.getRole());
    }

    private void establishSession(HttpServletRequest request, HttpServletResponse response,
                                  AppUserPrincipal principal) {
        UsernamePasswordAuthenticationToken authentication =
                UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);

        // Rotate the session identifier on privilege change (session fixation).
        HttpSession session = request.getSession(true);
        String previousId = session.getId();
        request.changeSessionId();
        sessionRegistry.removeSessionInformation(previousId);
        sessionRegistry.registerNewSession(session.getId(), principal);
        securityContextRepository.saveContext(context, request, response);
    }

    private void expireSessions(Long userId) {
        for (Object registered : sessionRegistry.getAllPrincipals()) {
            if (registered instanceof AppUserPrincipal principal && principal.getId().equals(userId)) {
                for (SessionInformation information : sessionRegistry.getAllSessions(registered, false)) {
                    information.expireNow();
                }
            }
        }
    }

    private void clearCookie(HttpServletResponse response, String name) {
        Cookie cookie = new Cookie(name, "");
        cookie.setPath("/");
        cookie.setHttpOnly(true);
        cookie.setMaxAge(0);
        response.addCookie(cookie);
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
