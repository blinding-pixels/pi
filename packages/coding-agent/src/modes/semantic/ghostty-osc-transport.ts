import type { SemanticEvent, SemanticSink } from "./types.ts";

const OSC_NUMBER = 6973;

export function isGhosttySemanticAccessibilityAvailable(
	environment: NodeJS.ProcessEnv = process.env,
	stdoutIsTTY = process.stdout.isTTY,
): boolean {
	return stdoutIsTTY === true && environment.GHOSTTY_SEMANTIC_ACCESSIBILITY === "1";
}

export class GhosttyOscSemanticSink implements SemanticSink {
	private readonly write: (value: string) => void;

	constructor(write: (value: string) => void = (value) => process.stdout.write(value)) {
		this.write = write;
	}

	publish(event: SemanticEvent): void {
		const payload = Buffer.from(JSON.stringify(event), "utf8").toString("base64");
		this.write(`\u001b]${OSC_NUMBER};${payload}\u001b\\`);
	}

	close(): void {}
}
