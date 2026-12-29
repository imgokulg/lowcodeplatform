package com.platform.user;

import io.github.cdimascio.dotenv.Dotenv;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class BootstrapAdminRunner {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CommandLineRunner createBootstrapAdmin(UserRepository users, PasswordEncoder passwordEncoder,
                                           com.platform.org.OrgMemberRepository members,
                                           com.platform.org.OrgService orgService) {
        return args -> {
            Dotenv dotenv = Dotenv.configure().directory("../").ignoreIfMissing().load();
            String username = resolve("BOOTSTRAP_ADMIN_USERNAME", dotenv, "admin");
            String email = resolve("BOOTSTRAP_ADMIN_EMAIL", dotenv, "admin@example.com");
            UserEntity existing = users.findByUsername(username).or(() -> users.findByEmailIgnoreCase(email)).orElse(null);
            if (existing != null) {
                if (members.findByUserId(existing.getId()).isEmpty()) orgService.createOrganization("Default Organization", existing);
                return;
            }
            String password = resolve("BOOTSTRAP_ADMIN_PASSWORD", dotenv, "ChangeMe123!");
            UserEntity admin = new UserEntity();
            admin.setUsername(username);
            admin.setEmail(email);
            admin.setDisplayName("Platform Administrator");
            admin.setPasswordHash(passwordEncoder.encode(password));
            admin = users.save(admin);
            orgService.createOrganization("Default Organization", admin);
        };
    }

    private String resolve(String key, Dotenv dotenv, String fallback) {
        String environment = System.getenv(key);
        if (environment != null && !environment.isBlank()) return environment;
        String value = dotenv.get(key);
        return value == null || value.isBlank() ? fallback : value;
    }
}
