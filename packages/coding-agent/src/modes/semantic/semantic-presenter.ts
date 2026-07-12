import type { AgentSession, AgentSessionEvent } from "../../core/agent-session.ts";
import type { AgentSessionRuntime } from "../../core/agent-session-runtime.ts";
import { sessionEntryToContextMessages } from "../../core/session-manager.ts";
import { semanticBlockFromMessage, semanticToolResultBlock } from "./semantic-block.ts";
import {
	SEMANTIC_PROTOCOL_VERSION,
	type SemanticEvent,
	type SemanticEventPayload,
	type SemanticSink,
} from "./types.ts";

const MAX_HISTORY_BLOCKS = 200;

export class SemanticPresenter {
	private readonly runtime: AgentSessionRuntime;
	private readonly sink: SemanticSink;
	private unsubscribeSession?: () => void;
	private unsubscribeRuntime?: () => void;
	private sequence = 0;
	private sessionId = "";

	constructor(runtime: AgentSessionRuntime, sink: SemanticSink) {
		this.runtime = runtime;
		this.sink = sink;
	}

	start(): void {
		this.bindSession(this.runtime.session);
		this.unsubscribeRuntime = this.runtime.subscribeSessionChange((session) => {
			this.bindSession(session);
		});
	}

	dispose(): void {
		this.unsubscribeSession?.();
		this.unsubscribeRuntime?.();
		if (this.sessionId) this.publish({ type: "close" });
		this.sink.close();
	}

	private bindSession(session: AgentSession): void {
		this.unsubscribeSession?.();
		this.sessionId = session.sessionManager.getSessionId();
		this.sequence = 0;
		this.publish({ type: "reset" });

		const entries = session.sessionManager.buildContextEntries();
		const blocks = entries
			.flatMap((entry) => sessionEntryToContextMessages(entry).map((message) => ({ entry, message })))
			.map(({ entry, message }, index) => semanticBlockFromMessage(message, `history:${entry.id}:${index}`))
			.filter((value) => value !== undefined)
			.slice(-MAX_HISTORY_BLOCKS);

		for (const block of blocks) this.publish({ type: "block", block });
		this.publish({ type: "activity", state: session.isStreaming ? "busy" : "idle" });
		this.unsubscribeSession = session.subscribe((event) => this.handleEvent(event));
	}

	private handleEvent(event: AgentSessionEvent): void {
		switch (event.type) {
			case "agent_start":
				this.publish({ type: "activity", state: "busy" });
				this.publish({
					type: "announcement",
					id: `agent-start:${Date.now()}`,
					text: "Pi is responding",
					priority: "polite",
				});
				break;
			case "message_end": {
				const block =
					event.message.role === "toolResult"
						? undefined
						: semanticBlockFromMessage(event.message, `message:${event.message.role}:${event.message.timestamp}`);
				if (block) this.publish({ type: "block", block });
				if (event.message.role === "assistant") {
					this.publish({
						type: "announcement",
						id: `assistant-end:${event.message.timestamp}`,
						text: event.message.stopReason === "error" ? "Response failed" : "Response complete",
						priority: event.message.stopReason === "error" ? "immediate" : "polite",
					});
				}
				break;
			}
			case "tool_execution_start":
				this.publish({
					type: "announcement",
					id: `tool-start:${event.toolCallId}`,
					text: `Running ${event.toolName}`,
					priority: "polite",
				});
				break;
			case "tool_execution_end": {
				const block = semanticToolResultBlock(
					event.toolCallId,
					event.toolName,
					event.result.content,
					event.isError,
				);
				if (block) this.publish({ type: "block", block });
				if (event.isError) {
					this.publish({
						type: "announcement",
						id: `tool-error:${event.toolCallId}`,
						text: `${event.toolName} failed`,
						priority: "immediate",
					});
				}
				break;
			}
			case "agent_settled":
				this.publish({ type: "activity", state: "idle" });
				break;
		}
	}

	private publish(event: SemanticEventPayload): void {
		this.sequence += 1;
		const semanticEvent: SemanticEvent = {
			...event,
			version: SEMANTIC_PROTOCOL_VERSION,
			sessionId: this.sessionId,
			sequence: this.sequence,
		};
		this.sink.publish(semanticEvent);
	}
}
