import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { describe, expect, it, vi } from "vitest";
import type { SessionEntry, SessionMessageEntry, SessionMessageInputSource } from "../src/core/session-manager.ts";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.ts";

type HistoryContext = {
	editor: { addToHistory: (text: string) => void };
	getUserMessageText: (message: AgentMessage) => string;
	renderSessionItems: (items: unknown[], options: { populateHistory?: boolean }) => void;
	shouldPopulateComposerHistory: (entry: SessionEntry) => entry is SessionMessageEntry;
};

type InteractiveModePrivate = {
	renderSessionEntries(
		this: HistoryContext,
		entries: SessionEntry[],
		options?: { updateFooter?: boolean; populateHistory?: boolean },
	): void;
	shouldPopulateComposerHistory(this: HistoryContext, entry: SessionEntry): entry is SessionMessageEntry;
};

const interactiveModePrototype = InteractiveMode.prototype as unknown as InteractiveModePrivate;

function userEntry(id: string, text: string, inputSource?: SessionMessageInputSource): SessionMessageEntry {
	return {
		type: "message",
		id,
		parentId: null,
		timestamp: "2026-07-19T00:00:00.000Z",
		message: {
			role: "user",
			content: [{ type: "text", text }],
			timestamp: 1,
		},
		...(inputSource ? { inputSource } : {}),
	};
}

function createContext(): HistoryContext {
	return {
		editor: { addToHistory: vi.fn() },
		getUserMessageText: (message) =>
			message.role === "user"
				? typeof message.content === "string"
					? message.content
					: message.content
							.filter((part) => part.type === "text")
							.map((part) => part.text)
							.join("\n")
				: "",
		renderSessionItems: vi.fn(),
		shouldPopulateComposerHistory: interactiveModePrototype.shouldPopulateComposerHistory,
	};
}

describe("InteractiveMode composer history", () => {
	it("restores only interactive user input", () => {
		const context = createContext();
		const entries: SessionEntry[] = [
			userEntry("interactive", "typed locally", "interactive"),
			userEntry("rpc", "sent over RPC", "rpc"),
			userEntry("extension", "sent by extension", "extension"),
			userEntry("legacy-user", "legacy human message"),
			userEntry("legacy-bridge", "[session-bridge inbound]\nmessage_id: bridge-1"),
			userEntry("legacy-interrupt", "[session-bridge interrupt replacement]\ninterrupt_id: interrupt-1"),
		];

		interactiveModePrototype.renderSessionEntries.call(context, entries, { populateHistory: true });

		expect(context.editor.addToHistory).toHaveBeenCalledTimes(2);
		expect(context.editor.addToHistory).toHaveBeenNthCalledWith(1, "typed locally");
		expect(context.editor.addToHistory).toHaveBeenNthCalledWith(2, "legacy human message");
		expect(context.renderSessionItems).toHaveBeenCalledWith(expect.any(Array), { populateHistory: false });
	});

	it("does not rebuild history when population is disabled", () => {
		const context = createContext();
		interactiveModePrototype.renderSessionEntries.call(context, [userEntry("interactive", "typed", "interactive")]);
		expect(context.editor.addToHistory).not.toHaveBeenCalled();
	});
});
