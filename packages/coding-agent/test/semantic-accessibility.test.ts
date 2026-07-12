import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { describe, expect, it } from "vitest";
import { GhosttyOscSemanticSink, isGhosttySemanticAccessibilityAvailable } from "../src/modes/semantic/index.ts";
import { semanticBlockFromMessage } from "../src/modes/semantic/semantic-block.ts";
import type { SemanticEvent } from "../src/modes/semantic/types.ts";

describe("semantic accessibility", () => {
	it("projects a user message without terminal rendering", () => {
		const message: AgentMessage = {
			role: "user",
			content: [{ type: "text", text: "explain this change" }],
			timestamp: 1,
		};

		expect(semanticBlockFromMessage(message, "message:1")).toEqual({
			id: "message:1",
			role: "user-message",
			label: "User message",
			text: "explain this change",
		});
	});

	it("encodes a versioned event in the Ghostty OSC transport", () => {
		let output = "";
		const sink = new GhosttyOscSemanticSink((value) => {
			output += value;
		});
		const event: SemanticEvent = {
			version: 1,
			sessionId: "session-1",
			sequence: 1,
			type: "announcement",
			id: "response-1",
			text: "Response complete",
			priority: "polite",
		};

		sink.publish(event);
		expect(output.startsWith("\u001b]6973;")).toBe(true);
		expect(output.endsWith("\u001b\\")).toBe(true);
		const encoded = output.slice("\u001b]6973;".length, -"\u001b\\".length);
		expect(JSON.parse(Buffer.from(encoded, "base64").toString("utf8"))).toEqual(event);
	});

	it("activates only in the paired Ghostty fork", () => {
		expect(isGhosttySemanticAccessibilityAvailable({ GHOSTTY_SEMANTIC_ACCESSIBILITY: "1" }, true)).toBe(true);
		expect(isGhosttySemanticAccessibilityAvailable({ TERM_PROGRAM: "ghostty" }, true)).toBe(false);
		expect(isGhosttySemanticAccessibilityAvailable({ GHOSTTY_SEMANTIC_ACCESSIBILITY: "1" }, false)).toBe(false);
	});
});
