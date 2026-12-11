<template>
  <div class="min-h-screen bg-[#0D0D0D] text-[#F5EDD8] max-w-md mx-auto relative">

    <!-- header -->
    <div class="flex items-center gap-3 px-4 py-4 border-b border-[#1e1e1e]">
      <NuxtLink to="/" class="w-8 h-8 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-[#C9A96E] text-sm">
        ←
      </NuxtLink>
      <div>
        <p class="text-sm font-serif">Book a visit</p>
        <p class="text-[9px] tracking-wider text-[#5a4e38]">{{ selectedService }} · {{ serviceDuration }} min</p>
      </div>
    </div>

    <!-- specialist -->
    <div class="px-4 pt-4">
      <p class="text-[9px] tracking-[0.16em] text-[#5a4e38] uppercase mb-3">Choose specialist</p>
      <div class="flex gap-4">
        <button
            v-for="specialist in specialists"
            :key="specialist.name"
            @click="selected.specialist = specialist.name"
            class="flex flex-col items-center gap-1"
        >
          <div
              class="w-10 h-10 rounded-full bg-[#1e1a14] flex items-center justify-center text-sm transition-all"
              :class="selected.specialist === specialist.name
              ? 'border border-[#C9A96E] text-[#C9A96E]'
              : 'border border-[#2a2a2a] text-[#444]'"
          >
            {{ specialist.initials }}
          </div>
          <span
              class="text-[8px]"
              :class="selected.specialist === specialist.name ? 'text-[#C9A96E]' : 'text-[#5a4e38]'"
          >
            {{ specialist.name }}
          </span>
        </button>
      </div>
    </div>

    <div class="h-px bg-[#1e1a14] mx-4 my-4" />

    <!-- calendar -->
    <div class="px-4">
      <div class="flex items-center justify-between mb-3">
        <span class="text-[9px] tracking-[0.16em] text-[#5a4e38] uppercase">Select date</span>
        <span class="text-xs text-[#c8b89a]">{{ monthLabel }}</span>
      </div>
      <div class="grid grid-cols-7 gap-1 text-center">
        <div v-for="day in ['Mo','Tu','We','Th','Fr','Sa','Su']" :key="day" class="text-[8px] text-[#5a4e38] py-1">
          {{ day }}
        </div>
        <div v-for="n in leadingBlanks" :key="'empty-'+n" />
        <button
            v-for="day in daysInMonth"
            :key="day"
            :disabled="day < todayDate"
            @click="selected.day = day"
            class="text-[10px] py-1.5 rounded-full transition-all"
            :class="selected.day === day
            ? 'bg-[#C9A96E] text-[#0D0D0D] font-medium'
            : day < todayDate ? 'text-[#333] cursor-default' : 'text-[#c8b89a] hover:text-[#C9A96E]'"
        >
          {{ day }}
        </button>
      </div>
    </div>

    <div class="h-px bg-[#1e1a14] mx-4 my-4" />

    <!-- time slots -->
    <div class="px-4">
      <p class="text-[9px] tracking-[0.16em] text-[#5a4e38] uppercase mb-3">Available time</p>
      <div class="grid grid-cols-3 gap-2">
        <button
            v-for="slot in timeSlots"
            :key="slot.time"
            :disabled="slot.taken"
            @click="!slot.taken && (selected.time = slot.time)"
            class="py-2 text-[10px] rounded-lg border transition-all"
            :class="slot.taken
            ? 'border-[#1a1a1a] text-[#2a2a2a] cursor-default'
            : selected.time === slot.time
              ? 'border-[#C9A96E] text-[#C9A96E] bg-[#1e1a0e]'
              : 'border-[#2a2a2a] text-[#555] hover:border-[#C9A96E]/50'"
        >
          {{ slot.time }}
        </button>
      </div>
    </div>

    <!-- confirm -->
    <!-- success message -->
    <div v-if="success" class="px-4 mt-6 pb-8 text-center">
      <p class="text-[#C9A96E] text-sm tracking-wider mb-1">Booking confirmed</p>
      <p class="text-[#5a4e38] text-xs">See you soon — you can find this visit in your profile</p>
      <NuxtLink to="/" class="block mt-4 text-xs text-[#444] underline">Back to home</NuxtLink>
    </div>

    <!-- confirm button -->
    <div v-else class="px-4 mt-6 pb-8">
      <button
          @click="confirmBooking"
          :disabled="loading"
          class="w-full py-3 text-xs tracking-[0.12em] uppercase rounded-lg border transition-all"
          :class="selected.specialist && selected.day && selected.time
      ? 'border-[#C9A96E] text-[#C9A96E] hover:bg-[#1e1a0e]'
      : 'border-[#222] text-[#333] cursor-default'"
      >
        {{ loading ? 'Confirming...' : 'Confirm booking' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
const supabase = useSupabaseClient()
const route = useRoute()
const selectedService = ref((route.query.service as string) || 'Hair styling')

// Same catalog as /services and the chat assistant's prompt.
const SERVICE_DURATIONS: Record<string, number> = {
  'Hair styling': 60,
  'Hair coloring': 120,
  'Facial care': 75,
  'Anti-age ritual': 90,
  'Body massage': 60,
  'Full ritual': 180,
  'Manicure': 45,
  'Pedicure': 60,
}
const serviceDuration = computed(() => SERVICE_DURATIONS[selectedService.value] ?? 60)

const specialists = [
  { name: 'Anna', initials: 'A' },
  { name: 'Marco', initials: 'M' },
  { name: 'Lisa', initials: 'L' },
  { name: 'Rita', initials: 'R' },
]

// Calendar is always anchored to the real current month/year instead of a
// hardcoded date, so it never drifts out of date again.
const today = new Date()
const year = today.getFullYear()
const month = today.getMonth() // 0-indexed
const todayDate = today.getDate()
const nowMinutes = today.getHours() * 60 + today.getMinutes()

const monthLabel = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
const daysInMonth = new Date(year, month + 1, 0).getDate()
// Week starts on Monday: convert JS getDay() (0=Sun..6=Sat) to 0=Mon..6=Sun.
const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7

const selected = reactive({
  specialist: 'Anna',
  day: todayDate,
  time: '11:00',
})

// Same opening hours as the chat assistant's system prompt: Mon-Sat 9-20, Sun 10-18.
function businessHours(dayOfWeek: number) {
  return dayOfWeek === 0 ? { open: 10, close: 18 } : { open: 9, close: 20 }
}

// Small deterministic hash so "taken" slots differ per specialist/day but
// stay stable on re-render, instead of being the same for every combination.
function hashString(key: string) {
  let h = 0
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0
  }
  return h
}

// Half-hour slots within the selected day's opening hours, with:
// - a couple of half-hours deterministically marked "busy" for the chosen
//   specialist/day — based on specialist + day only, so a master's booked
//   time doesn't change just because a different service is selected
// - a start time excluded if the service's full [start, start+duration)
//   span would overlap one of those busy half-hours, or run past closing
// - today's already-passed times disabled so you can't book the past
const timeSlots = computed(() => {
  const dayOfWeek = new Date(year, month, selected.day).getDay()
  const { open, close } = businessHours(dayOfWeek)

  const closeMinutes = close * 60
  const duration = serviceDuration.value

  // Full half-hour grid for the day, independent of the selected service.
  const dayGrid: number[] = []
  for (let h = open; h < close; h++) {
    for (const m of [0, 30]) {
      dayGrid.push(h * 60 + m)
    }
  }

  let seed = hashString(`${selected.specialist}-${selected.day}`)
  const busyStarts = new Set<number>()
  while (busyStarts.size < Math.min(2, dayGrid.length)) {
    seed = (seed * 1103515245 + 12345) >>> 0
    busyStarts.add(dayGrid[seed % dayGrid.length])
  }

  const isToday = selected.day === todayDate

  const slots: { time: string; taken: boolean }[] = []
  for (const startMinutes of dayGrid) {
    // Last possible start is "closing time minus duration" — a booking
    // can't start if the service wouldn't finish before closing.
    if (startMinutes + duration > closeMinutes) continue

    const overlapsBusy = Array.from(busyStarts).some(
        busyStart => startMinutes < busyStart + 30 && busyStart < startMinutes + duration
    )
    const isPast = isToday && startMinutes <= nowMinutes

    slots.push({
      time: `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`,
      taken: overlapsBusy || isPast,
    })
  }

  return slots
})

const loading = ref(false)
const success = ref(false)

async function confirmBooking() {
  if (!selected.specialist || !selected.day || !selected.time) return

  loading.value = true

  const { error } = await supabase.from('bookings').insert({
    specialist: selected.specialist,
    booking_date: `${year}-${String(month + 1).padStart(2, '0')}-${String(selected.day).padStart(2, '0')}`,
    booking_time: selected.time,
    service: selectedService.value,
  })

  loading.value = false

  if (!error) {
    success.value = true
  }
}</script>
