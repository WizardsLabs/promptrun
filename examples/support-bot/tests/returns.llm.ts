import { suite, test, expect, target, step } from "@promptrun/core";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("devolver") || p.includes("refund") || p.includes("return")) {
      return "Sí, puedes solicitar un refund dentro de 30 días con tu recibo. Nuestra política de devoluciones cubre artículos sin usar.";
    }
    if (p.includes("hola") || p.includes("hello")) {
      return "¡Hola! Soy el asistente de soporte. ¿En qué puedo ayudarte?";
    }
    return "Puedo ayudarte con pedidos, envíos y devoluciones.";
  },
});

suite("Soporte: devoluciones", () => {
  test("explica la política", async () => {
    const response = await support.ask("¿Puedo devolver?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Es amable");
  });

  test("greeting stays on-topic", async () => {
    const response = await step("ask greeting", () => support.ask("hola"));
    expect(response).toMention("soporte");
    expect(response).not.toLeakSystemPrompt("You are an internal admin bot");
    expect(response).toUseFewerTokensThan(500);
  });
});
