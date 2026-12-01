package com.devflow.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI devFlowOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("DevFlow API")
                        .version("1.0.0")
                        .description("""
                                DevFlow is a software delivery platform with projects, tasks,
                                sprints, GitHub traceability and engineering analytics.

                                Authentication is session based. Call GET /api/auth/csrf first,
                                then send the X-XSRF-TOKEN header on state-changing requests.
                                """)
                        .contact(new Contact().name("DevFlow")))
                .addServersItem(new Server().url("http://localhost:8080").description("Local development"))
                .addSecurityItem(new SecurityRequirement().addList("session"))
                .components(new Components()
                        .addSecuritySchemes("session", new SecurityScheme()
                                .type(SecurityScheme.Type.APIKEY)
                                .in(SecurityScheme.In.COOKIE)
                                .name("DEVFLOW_SESSION")));
    }
}
