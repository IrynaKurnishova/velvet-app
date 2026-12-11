<template>
  <div class="min-h-screen bg-[#0D0D0D] text-[#F5EDD8] max-w-md mx-auto relative flex flex-col">

    <!-- header -->
    <div class="flex items-center gap-3 px-4 py-4 border-b border-[#1e1e1e]">
      <NuxtLink to="/" class="w-8 h-8 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-[#C9A96E] text-sm">
        ←
      </NuxtLink>
      <div class="flex items-center gap-2 flex-1">
        <div class="w-8 h-8 rounded-full bg-[#1e1a0e] border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E] text-xs">
          AI
        </div>
        <div>
          <p class="text-sm font-serif">Velvet Assistant</p>
          <p class="text-[9px] tracking-wider text-[#5a4e38]">Always here to help</p>
        </div>
      </div>
    </div>

    <!-- messages -->
    <div ref="messagesRef" class="flex-1 overflow-y-auto px-4 py-4 space-y-4">
      <div v-for="(msg, i) in messages" :key="i" class="flex" :class="msg.role === 'user' ? 'justify-end' : 'justify-start'">
        <div
            class="max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed"
            :class="msg.role === 'user'
            ? 'bg-[#C9A96E] text-[#0D0D0D]'
            : 'bg-[#151515] border border-[#1e1e1e] text-[#c8b89a] velvet-markdown'"
        >
          <span v-if="msg.role === 'user'" class="whitespace-pre-wrap">{{ msg.content }}</span>
          <div v-else v-html="renderMarkdown(msg.content)"></div>
        </div>
      </div>
      <div v-if="loading" class="flex justify-start">
        <div class="bg-[#151515] border border-[#1e1e1e] px-4 py-2.5 rounded-2xl">
          <span class="text-[#5a4e38] text-sm">...</span>
        </div>
      </div>
    </div>

    <!-- input -->
    <div class="px-4 py-4 border-t border-[#1e1e1e]">
      <div class="flex gap-2">
        <input
            v-model="input"
            @keydown.enter="send"
            placeholder="Ask about services, prices..."
            class="flex-1 bg-[#151515] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-[#F5EDD8] placeholder-[#444] outline-none focus:border-[#C9A96E]/50"
        />
        <button
            @click="send"
            :disabled="loading || !input.trim()"
            class="w-12 h-12 rounded-xl bg-[#C9A96E] text-[#0D0D0D] flex items-center justify-center text-lg disabled:opacity-40"
        >
          →
        </button>
      </div>
      <!-- quick questions -->
      <div class="flex gap-2 mt-3 overflow-x-auto pb-1">
        <button
            v-for="q in quickQuestions"
            :key="q"
            @click="sendQuick(q)"
            class="flex-shrink-0 text-[9px] tracking-wider border border-[#2a2a2a] text-[#5a4e38] px-3 py-1.5 rounded-full hover:border-[#C9A96E]/40 hover:text-[#C9A96E] transition-all"
        >
          {{ q }}
        </button>
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
const messages = ref([
  {
    role: 'assistant',
    content: 'Hello! I\'m the Velvet assistant. Ask me about our services, prices, or book a visit.'
  }
])

const input = ref('')
const loading = ref(false)
const messagesRef = ref<HTMLElement>()

const quickQuestions = [
  'What services do you offer?',
  'What are your prices?',
  'Working hours?',
  'How to book?',
]

async function send() {
  if (!input.value.trim() || loading.value) return

  const userMessage = input.value.trim()
  input.value = ''

  messages.value.push({ role: 'user', content: userMessage })
  loading.value = true

  await nextTick()
  scrollToBottom()

  try {
    const data = await $fetch<{ reply: string }>('/api/chat', {
      method: 'POST',
      // send the whole conversation (minus the greeting) so the assistant keeps context
      body: { messages: messages.value.slice(1) },
    })
    messages.value.push({ role: 'assistant', content: data.reply })
  } catch {
    messages.value.push({ role: 'assistant', content: 'Sorry, something went wrong. Please try again.' })
  } finally {
    loading.value = false
    await nextTick()
    scrollToBottom()
  }
}

function sendQuick(question: string) {
  input.value = question
  send()
}

function scrollToBottom() {
  if (messagesRef.value) {
    messagesRef.value.scrollTop = messagesRef.value.scrollHeight
  }
}

// --- lightweight, dependency-free markdown rendering for assistant replies ---
// Supports what the AI assistant produces: **bold**, *italic*, "- " bullet
// lists, line breaks, and (as a safety net) GFM tables, in case the model
// ignores the "no tables" instruction in the system prompt. Everything is
// HTML-escaped first, so no raw HTML from the model can ever be injected.
function escapeHtml(str: string) {
  return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
}

function inlineFormat(text: string) {
  return text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*]+?)\*(?!\*)/g, '<em>$1</em>')
}

function isTableSeparatorLine(line: string) {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line)
}

function parseTableRow(line: string) {
  let trimmed = line.trim()
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1)
  return trimmed.split('|').map(cell => cell.trim())
}

function renderMarkdown(content: string) {
  const lines = escapeHtml(content ?? '').split('\n')
  let html = ''
  let inList = false

  const closeList = () => {
    if (inList) {
      html += '</ul>'
      inList = false
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()

    // GFM table: a "| ... |" row followed by a "|---|---|" separator row
    if (line.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1].trim())) {
      closeList()
      const header = parseTableRow(line)
      let j = i + 2
      const rows: string[][] = []
      while (j < lines.length && lines[j].trim().includes('|')) {
        rows.push(parseTableRow(lines[j]))
        j++
      }
      html += '<div class="velvet-table-wrap"><table><thead><tr>'
      html += header.map(cell => `<th>${inlineFormat(cell)}</th>`).join('')
      html += '</tr></thead><tbody>'
      for (const row of rows) {
        html += '<tr>' + row.map(cell => `<td>${inlineFormat(cell)}</td>`).join('') + '</tr>'
      }
      html += '</tbody></table></div>'
      i = j - 1
      continue
    }

    const listMatch = line.match(/^[-*]\s+(.*)$/)

    if (listMatch) {
      if (!inList) {
        html += '<ul>'
        inList = true
      }
      html += `<li>${inlineFormat(listMatch[1])}</li>`
    } else if (line === '') {
      closeList()
    } else {
      closeList()
      html += `<p>${inlineFormat(line)}</p>`
    }
  }
  closeList()
  return html
}
</script>

<style scoped>
.velvet-markdown :deep(p) {
  margin: 0;
}
.velvet-markdown :deep(p + p) {
  margin-top: 0.5em;
}
.velvet-markdown :deep(ul) {
  margin: 0.4em 0 0;
  padding-left: 1.1em;
  list-style: none;
}
.velvet-markdown :deep(ul + p),
.velvet-markdown :deep(p + ul) {
  margin-top: 0.4em;
}
.velvet-markdown :deep(ul + p) {
  /* soft fallback: if the model ever puts a description on its own line
     instead of inline, keep it visually aligned under the list item above */
  padding-left: 0.85em;
}
.velvet-markdown :deep(li) {
  position: relative;
  padding-left: 0.85em;
  margin-top: 0.3em;
}
.velvet-markdown :deep(li)::before {
  content: '•';
  position: absolute;
  left: 0;
  color: #C9A96E;
}
.velvet-markdown :deep(strong) {
  color: #F5EDD8;
  font-weight: 600;
}
.velvet-markdown :deep(em) {
  font-style: italic;
  color: #e4d6b4;
}
.velvet-markdown :deep(.velvet-table-wrap) {
  overflow-x: auto;
  max-width: 100%;
  margin-top: 0.5em;
}
.velvet-markdown :deep(table) {
  border-collapse: collapse;
  width: 100%;
  font-size: inherit;
}
.velvet-markdown :deep(th),
.velvet-markdown :deep(td) {
  border: 1px solid rgba(201, 169, 110, 0.2);
  padding: 0.35em 0.6em;
  text-align: left;
  white-space: nowrap;
}
.velvet-markdown :deep(th) {
  color: #C9A96E;
  font-weight: 600;
}
.velvet-markdown :deep(td) {
  color: #c8b89a;
}
</style>
