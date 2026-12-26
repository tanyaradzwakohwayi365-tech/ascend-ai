import { UserVault, MemoryFact, ChatMessage, updateUserVault } from './cryptoVault';

export function saveActiveChatToVault(
  vault: UserVault,
  messages: ChatMessage[],
  threadType: 'career' | 'general' = 'career'
): UserVault {
  const trimmed = messages.slice(-60);
  const updated: UserVault =
    threadType === 'general'
      ? { ...vault, generalChatHistory: trimmed }
      : { ...vault, activeChatHistory: trimmed };
  updateUserVault(updated);
  return updated;
}

export function addManualMemoryFact(
  vault: UserVault,
  factText: string,
  sourceMode = 'manual'
): UserVault {
  const clean = factText.trim();
  if (!clean) return vault;

  const existing = vault.aiMemories || [];
  if (existing.some((m) => m.fact.toLowerCase() === clean.toLowerCase())) {
    return vault;
  }

  const newFact: MemoryFact = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fact: clean,
    sourceMode,
    updatedAt: Date.now(),
  };

  const updated: UserVault = {
    ...vault,
    aiMemories: [newFact, ...existing].slice(0, 35),
  };
  updateUserVault(updated);
  return updated;
}

export function deleteMemoryFact(vault: UserVault, memoryId: string): UserVault {
  const updated: UserVault = {
    ...vault,
    aiMemories: (vault.aiMemories || []).filter((m) => m.id !== memoryId),
  };
  updateUserVault(updated);
  return updated;
}

export function clearAllMemoryFacts(vault: UserVault): UserVault {
  const updated: UserVault = {
    ...vault,
    aiMemories: [],
  };
  updateUserVault(updated);
  return updated;
}

export async function distillConversationMemory(
  vault: UserVault,
  recentMessages: ChatMessage[],
  sourceMode: string
): Promise<UserVault> {
  if (recentMessages.length < 2) return vault;

  const lastTurns = recentMessages
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 600)}`)
    .join('\n');

  const existingFactsList = (vault.aiMemories || []).map((m) => `- ${m.fact}`).join('\n');

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        engineId: 'memory-distiller',
        singleInput: `EXISTING MEMORIES:\n${existingFactsList || 'None yet.'}\n\nRECENT CONVERSATION:\n${lastTurns}`,
        stream: false,
      }),
    });

    if (!res.ok) return vault;
    const data = await res.json();
    const raw = (data.text || '').replace(/```json|```/g, '').trim();
    const extracted: string[] = JSON.parse(raw);

    if (!Array.isArray(extracted) || extracted.length === 0) return vault;

    let currentVault = vault;
    for (const item of extracted) {
      if (typeof item === 'string' && item.trim().length > 4) {
        currentVault = addManualMemoryFact(currentVault, item.trim(), sourceMode);
      }
    }
    return currentVault;
  } catch {
    return vault;
  }
}

 
