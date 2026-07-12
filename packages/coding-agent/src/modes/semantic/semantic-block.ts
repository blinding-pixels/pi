import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { ImageContent, TextContent } from "@earendil-works/pi-ai";
import type { SemanticBlock, SemanticBlockRole } from "./types.ts";

const MAX_BLOCK_TEXT_LENGTH = 4_096;

function textFromContent(content: string | (TextContent | ImageContent)[]): string {
	if (typeof content === "string") return content;

	return content
		.map((part) => {
			if (part.type === "text") return part.text;
			if (part.type === "image") return `[Image: ${part.mimeType}]`;
			return "";
		})
		.filter(Boolean)
		.join("\n");
}

function assistantText(message: Extract<AgentMessage, { role: "assistant" }>): string {
	const text = message.content
		.filter((part): part is TextContent => part.type === "text")
		.map((part) => part.text)
		.join("");

	if (text) return text;
	if (message.errorMessage) return message.errorMessage;
	return message.content.some((part) => part.type === "toolCall") ? "Tool request" : "Empty response";
}

function truncateText(text: string): string {
	const normalized = text.replace(/\r/g, "").trim();
	if (normalized.length <= MAX_BLOCK_TEXT_LENGTH) return normalized;
	return `${normalized.slice(0, MAX_BLOCK_TEXT_LENGTH)}\n[Content truncated for accessibility review]`;
}

function block(
	id: string,
	role: SemanticBlockRole,
	label: string,
	text: string,
	isError?: boolean,
): SemanticBlock | undefined {
	const value = truncateText(text);
	if (!value) return undefined;
	return { id, role, label, text: value, ...(isError === undefined ? {} : { isError }) };
}

export function semanticBlockFromMessage(message: AgentMessage, id: string): SemanticBlock | undefined {
	switch (message.role) {
		case "user":
			return block(id, "user-message", "User message", textFromContent(message.content));
		case "assistant":
			return block(
				id,
				"assistant-message",
				message.stopReason === "error" ? "Assistant error" : "Assistant response",
				assistantText(message),
				message.stopReason === "error",
			);
		case "toolResult":
			return block(
				id,
				"tool-result",
				`${message.isError ? "Failed tool" : "Tool result"}: ${message.toolName}`,
				textFromContent(message.content),
				message.isError,
			);
		case "bashExecution":
			return block(
				id,
				"bash-result",
				`Shell command: ${message.command}`,
				message.output || "No output",
				message.exitCode !== undefined && message.exitCode !== 0,
			);
		case "branchSummary":
			return block(id, "system-message", "Branch summary", message.summary);
		case "compactionSummary":
			return block(id, "system-message", "Compaction summary", message.summary);
		case "custom":
			if (!message.display) return undefined;
			return block(id, "system-message", message.customType, textFromContent(message.content));
	}
}

export function semanticToolResultBlock(
	toolCallId: string,
	toolName: string,
	content: (TextContent | ImageContent)[],
	isError: boolean,
): SemanticBlock | undefined {
	return block(
		`tool:${toolCallId}`,
		"tool-result",
		`${isError ? "Failed tool" : "Tool result"}: ${toolName}`,
		textFromContent(content),
		isError,
	);
}
