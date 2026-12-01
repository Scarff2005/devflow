package com.devflow.integration.github;

import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * GitHub signs the raw request body, so these tests exercise the real
 * HMAC-SHA256 comparison rather than a mocked verifier.
 */
class GithubWebhookSignatureTest {

    private static final String SECRET = "test-webhook-secret";
    private static final String PAYLOAD = """
            {"action":"opened","pull_request":{"number":42},"repository":{"full_name":"northstar-labs/devflow-platform"}}
            """;

    @Test
    void acceptsSignatureProducedWithTheConfiguredSecret() throws Exception {
        String signature = sign(PAYLOAD, SECRET);

        assertThat(GithubWebhookService.verifySignature(PAYLOAD, signature, SECRET)).isTrue();
    }

    @Test
    void rejectsTamperedPayload() throws Exception {
        String signature = sign(PAYLOAD, SECRET);

        assertThat(GithubWebhookService.verifySignature(PAYLOAD + " ", signature, SECRET)).isFalse();
    }

    @Test
    void rejectsSignatureFromAnotherSecret() throws Exception {
        String signature = sign(PAYLOAD, "another-secret");

        assertThat(GithubWebhookService.verifySignature(PAYLOAD, signature, SECRET)).isFalse();
    }

    @Test
    void rejectsMissingOrMalformedSignature() {
        assertThat(GithubWebhookService.verifySignature(PAYLOAD, null, SECRET)).isFalse();
        assertThat(GithubWebhookService.verifySignature(PAYLOAD, "sha1=abc", SECRET)).isFalse();
        assertThat(GithubWebhookService.verifySignature(PAYLOAD, "sha256=not-hex", SECRET)).isFalse();
        assertThat(GithubWebhookService.verifySignature(PAYLOAD, "sha256=", SECRET)).isFalse();
        assertThat(GithubWebhookService.verifySignature((String) null, "sha256=abc", SECRET)).isFalse();
        assertThat(GithubWebhookService.verifySignature((byte[]) null, "sha256=abc", SECRET)).isFalse();
    }

    @Test
    void verifiesNonAsciiPayloadUsingTheRawBytes() throws Exception {
        byte[] payload = "{\"title\":\"Café — naïve\"}".getBytes(StandardCharsets.UTF_8);
        String signature = sign(payload, SECRET);

        assertThat(GithubWebhookService.verifySignature(payload, signature, SECRET)).isTrue();
    }

    @Test
    void rejectsWhenSecretIsNotConfigured() throws Exception {
        String signature = sign(PAYLOAD, SECRET);

        assertThat(GithubWebhookService.verifySignature(PAYLOAD, signature, "")).isFalse();
        assertThat(GithubWebhookService.verifySignature(PAYLOAD, signature, null)).isFalse();
    }

    private static String sign(String payload, String secret) throws Exception {
        return sign(payload.getBytes(StandardCharsets.UTF_8), secret);
    }

    private static String sign(byte[] payload, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));
    }
}
