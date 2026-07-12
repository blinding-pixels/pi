export const SEMANTIC_PROTOCOL_VERSION = 1 as const;

export type SemanticBlockRole = "user-message" | "assistant-message" | "tool-result" | "bash-result" | "system-message";

export interface SemanticBlock {
	id: string;
	role: SemanticBlockRole;
	label: string;
	text: string;
	isError?: boolean;
}

interface SemanticEventBase {
	version: typeof SEMANTIC_PROTOCOL_VERSION;
	sessionId: string;
	sequence: number;
}

export type SemanticEventPayload =
	| { type: "reset" }
	| { type: "block"; block: SemanticBlock }
	| { type: "activity"; state: "busy" | "idle" }
	| {
			type: "announcement";
			id: string;
			text: string;
			priority: "polite" | "immediate";
	  }
	| { type: "close" };

export type SemanticEvent = SemanticEventBase & SemanticEventPayload;

export interface SemanticSink {
	publish(event: SemanticEvent): void;
	close(): void;
}
