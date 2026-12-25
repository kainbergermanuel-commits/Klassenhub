import { addDaysISO, localDateOf, todayLocal, isOver, isActionable } from '@/lib/date'
import { computeStreak, currentMilestone, findBreakingHomework, freezeWouldHelp, crystalWouldHelp, groupFrozenByStudent, effectiveDueDate, VETERAN_MILESTONE } from '@/lib/streak'
import { hwForStudent } from '@/lib/homeworkScope'
import { countClassGoalDone, suggestGoalTarget } from '@/lib/classGoal'
import { defaultWeeklyTemplateKeys, recentTemplateKeys, computeQuestProgress } from '@/lib/quests'
import type { QuestResult } from '@/lib/quests'
import { buildQuestContext, buildFeasibility } from '@/lib/questContext'
import { findQuestTemplate } from '@/lib/questVault'
import { assignGuilds, findMyGuild, weeklyGuildQuestKey, findGuildQuestTemplate, computeGuildQuestProgress } from '@/lib/guilds'
import type { Guild, GuildQuestResult, GuildMember } from '@/lib/guilds'
import { buildDutyDone, confirmableWeekday, dutyDoneWeekdays } from '@/lib/duty'
import { collectAchievements, countAchievements } from '@/lib/achievements'
import { buildGuideNote, buildChronicle } from '@/lib/heldenbuch'
import { getSeasonTheme, isArcUnlocked, splitterFound, awakenedSignCount, currentStageIndex, worldStoryMoments } from '@/lib/seasonTheme'
import { activeRiddles } from '@/lib/riddles'
import { adventureUnlocked } from '@/lib/adventureStart'
import { StudentHomeAlt as StudentHome } from '@/components/home/AltStart'
import type { HomeworkWithStatus } from '@/lib/types'
import { type Gemeinsam } from './gemeinsam'

/** Alte Kinder-Startseite mit Abenteuer. Ruht, solange ABENTEUER_AN aus ist (lib/abenteuer.ts). */
export default async function startKindAlt(g: Gemeinsam) {
  const { user, profile, activeClassId, isPreview, supabase, today, dutyWeekStart, currentSeason, upcomingEventCount, classGoal, homeworkAll, homework, upcomingReminders, duties, upcomingEvents } = g
  const [
    { data: completions },
    { data: allStudents },
  ] = await Promise.all([
    supabase.from('homework_completions').select('homework_id,completed_at').eq('student_id', user.id),
    supabase.from('profiles').select('id,full_name,avatar_color,avatar_seed,avatar_hair_color,avatar_skin_color').eq('class_id', activeClassId).eq('role', 'student'),
  ])

  // Ganzes Schuljahr kommt bereits aus dem rollenübergreifenden Batch oben
  // (homeworkAll) — keine eigene Abfrage mehr nötig.
  // Für DIESES Kind geltende HÜ. Bei einer echten Schüler-Sitzung hat die
  // RLS bereits gefiltert; in der Lehrer-VORSCHAU (lib/previewAuth.ts) wird
  // nur das Profil getauscht und die Sitzung bleibt die der Lehrperson —
  // dort ist dieser Aufruf der einzige Schutz.
  const allHwForStreak = hwForStudent(homeworkAll, user.id)

  const doneIds = new Set((completions ?? []).map(c => c.homework_id))

  const studentIdsS = (allStudents ?? []).map(s => s.id)
  const dutyIds = duties.map(d => d.id)
  const reminderIds = upcomingReminders.map(r => r.id)
  // Bewusst homeworkAll und NICHT die eigene gefilterte Liste: mit diesen
  // IDs werden gleich die Erledigungen der GANZEN Klasse geladen (für
  // Klassenziel und Gilde). Gefiltert fehlten die Erledigungen der anderen
  // zu einer HÜ, von der ausgerechnet ich ausgenommen bin.
  const allHwIds = homeworkAll.map(h => h.id)
  const weekStart = dutyWeekStart
  const weekEnd = addDaysISO(6, new Date(`${weekStart}T00:00:00`))

  // ─── Alle voneinander unabhängigen Folge-Queries gebündelt (vorher 6
  // sequenzielle Round-Trips) — jede hängt nur von IDs/Daten ab, die durch
  // den ersten Batch oben schon vorliegen, nicht voneinander. ─────────────
  const [
    { data: freezesS },
    { data: extensionsS },
    { data: myViews },
    { data: dutyCompletionsRaw },
    { data: allCompletionsStudent },
    { data: myChoices },
    { data: myMilestones },
    { data: recentNudges },
  ] = await Promise.all([
    studentIdsS.length > 0
      ? supabase.from('streak_freezes').select('student_id,homework_id,created_at').in('student_id', studentIdsS)
      : Promise.resolve({ data: [] }),
    studentIdsS.length > 0
      ? supabase.from('homework_extensions').select('student_id,homework_id,extra_days,created_at').in('student_id', studentIdsS)
      : Promise.resolve({ data: [] }),
    reminderIds.length > 0
      ? supabase.from('reminder_views').select('reminder_id').eq('student_id', user.id).in('reminder_id', reminderIds)
      : Promise.resolve({ data: [] }),
    dutyIds.length > 0
      ? supabase.from('duty_completions').select('duty_id,student_id,weekday').in('duty_id', dutyIds)
      : Promise.resolve({ data: [] }),
    allHwIds.length > 0
      ? supabase.from('homework_completions').select('homework_id,student_id,confirmed_by_parent_at,completed_at').in('homework_id', allHwIds)
      : Promise.resolve({ data: [] }),
    supabase.from('quest_choices').select('template_key,choice_key').eq('student_id', user.id).eq('week_start', weekStart),
    supabase.from('streak_confirmations').select('milestone,confirmed_at').eq('student_id', user.id).order('confirmed_at', { ascending: false }),
    // Botenfeder (Balance-Fahrplan Phase 3) — hier schon mitgeladen statt erst
    // bei den Erfolgen weiter unten, da nur von user.id abhängig.
    supabase.from('parent_nudges').select('created_at').eq('student_id', user.id).order('created_at', { ascending: false }).limit(5),
  ])

  const frozenByStudentS = groupFrozenByStudent(freezesS ?? [])
  const freezeUsedThisSeasonS = new Set((freezesS ?? []).filter(f => f.created_at.slice(0, 7) === currentSeason).map(f => f.student_id))

  // ─── ZEITKRISTALL (HÜ-Fristverlängerung, siehe lib/streak.ts effectiveDueDate) ──
  const extensionsByStudentS = new Map<string, Map<string, number>>()
  const crystalUsedThisSeasonS = new Set<string>()
  for (const e of extensionsS ?? []) {
    if (!extensionsByStudentS.has(e.student_id)) extensionsByStudentS.set(e.student_id, new Map())
    extensionsByStudentS.get(e.student_id)!.set(e.homework_id, e.extra_days)
    if (e.created_at.slice(0, 7) === currentSeason) crystalUsedThisSeasonS.add(e.student_id)
  }

  // Wochenliste der Startseite: normalerweise nur bevorstehende HÜ. Eine per
  // Zeitkristall verlängerte HÜ ist aber noch nicht vorbei und muss abhakbar
  // bleiben — sonst wäre das Werkzeug wirkungslos. Sie kommt deshalb zurück
  // in die Liste, obwohl ihr rohes Fälligkeitsdatum schon vergangen ist.
  const myExtensions = extensionsByStudentS.get(user.id)
  const extendedStillOpen = myExtensions
    ? allHwForStreak.filter(h =>
        isOver(h.due_date, today) &&
        isActionable(effectiveDueDate(h.due_date, h.id, myExtensions), today))
    : []
  // `homework` ist die Liste der ganzen Klasse (die Lehrer-Zweige brauchen
  // sie so). Für die eigene Wochenliste zählt nur, was für dieses Kind gilt.
  // Bei einer echten Schüler-Sitzung ist das schon durch die RLS erledigt,
  // in der Lehrer-Vorschau nicht (siehe lib/previewAuth.ts).
  const myHomework = hwForStudent(homework, user.id)
  const homeworkWithStatus: HomeworkWithStatus[] = [...myHomework, ...extendedStillOpen].map(h => ({
    ...h,
    done: doneIds.has(h.id),
    ...(myExtensions?.has(h.id)
      ? { extended_due_date: effectiveDueDate(h.due_date, h.id, myExtensions) }
      : {}),
  }))

  const myViewedIds: string[] = (myViews ?? []).map(v => v.reminder_id)
  // ALLE eigenen Dienste, nicht nur der erste: bei zwei Zuteilungen war der
  // zweite nirgends abhakbar, wodurch "durchgehalten" dauerhaft falsch blieb.
  const myDutyRows = duties.filter(d => d.assignee_ids.includes(user.id))
  const myDuty = myDutyRows[0] ?? null

  // ─── DIENST-SELBSTBESTÄTIGUNG (SDT: Kind kontrolliert sich selbst) ───────
  const { doneByDutyStudent, keptUpStudents, assignedStudents: dutyAssignedStudents, dutyDayCounts } = buildDutyDone(duties, dutyCompletionsRaw ?? [], dutyWeekStart)

  // Dienst-Partner (übrige zugeteilte Kinder) für das Dienst-Modul — aus den
  // bereits geladenen Klassen-Profilen, keine neue Query.
  const profileById = new Map((allStudents ?? []).map(s => [s.id, s]))
  const myDuties = myDutyRows.map(d => ({
    id: d.id,
    name: d.duty_name,
    doneWeekdays: dutyDoneWeekdays(doneByDutyStudent, d.id, user.id),
    partners: d.assignee_ids
      .filter((id: string) => id !== user.id)
      .map((id: string) => profileById.get(id))
      .filter((s): s is NonNullable<typeof s> => !!s)
      .map(s => ({
        full_name: s.full_name,
        avatar_color: s.avatar_color ?? '#0F8A82',
        avatar_seed: s.avatar_seed ?? null,
        avatar_hair_color: s.avatar_hair_color ?? null,
        avatar_skin_color: s.avatar_skin_color ?? null,
      })),
  }))
  // Bei mehreren Diensten zählt der beste — dieselbe Schwelle wie bei der
  // Gilden-Dienstquest (dutyDayCounts), damit Solo und Gilde nicht abweichen.
  const dutyDoneCount = myDuties.length > 0 ? Math.max(...myDuties.map(d => d.doneWeekdays.length)) : 0

  // Eigener Streak: sofort sichtbar (auch unbestätigt)
  const streak = computeStreak(doneIds, allHwForStreak, today, frozenByStudentS.get(user.id), extensionsByStudentS.get(user.id))

  // Alle Erledigungen der Klasse (nur eltern-bestätigte) — Basis für eigenen
  // Streak, Gilden-Aggregation und Social-Proof-Nudge weiter unten.
  const confirmedByStudentS = new Map<string, Set<string>>()
  for (const c of allCompletionsStudent ?? []) {
    if ((c as any).confirmed_by_parent_at) {
      if (!confirmedByStudentS.has(c.student_id)) confirmedByStudentS.set(c.student_id, new Set())
      confirmedByStudentS.get(c.student_id)!.add(c.homework_id)
    }
  }
  // Eigener bestätigter Streak → verdient die Flammen. Pending = eigener (actual)
  // Meilenstein liegt über dem bereits bestätigten ⇒ "warte auf Eltern".
  const confirmedStreak = computeStreak(confirmedByStudentS.get(user.id) ?? new Set(), allHwForStreak, today, frozenByStudentS.get(user.id), extensionsByStudentS.get(user.id))
  const actualMs = currentMilestone(streak)
  const pendingMilestone = streak >= 5 && actualMs > currentMilestone(confirmedStreak) ? actualMs : null

  const myConfirmedForStreak = confirmedByStudentS.get(user.id) ?? new Set<string>()
  const myFrozenForStreak = frozenByStudentS.get(user.id)
  const myExtForStreak = extensionsByStudentS.get(user.id)
  const broken = findBreakingHomework(myConfirmedForStreak, allHwForStreak, today, myFrozenForStreak, myExtForStreak) !== null
  const jokerUsedThisSeason = freezeUsedThisSeasonS.has(user.id)
  // Verfügbar nur, wenn das Item die Streak hier auch wirklich rettet
  // (deckt sich mit dem Wirkungs-Guard in useStreakFreeze/useTimeCrystal).
  const jokerAvailable = freezeWouldHelp(myConfirmedForStreak, allHwForStreak, today, myFrozenForStreak, myExtForStreak) && !jokerUsedThisSeason
  const crystalUsedThisSeason = crystalUsedThisSeasonS.has(user.id)
  const crystalAvailable = crystalWouldHelp(myConfirmedForStreak, allHwForStreak, today, myFrozenForStreak, myExtForStreak) && !crystalUsedThisSeason

  // ─── RÄTSEL-QUEST (Arc-Item, siehe lib/riddles.ts) ───────────────────────
  // Eine kleine eigene Query (nur student_id, indexiert) — bewusst NICHT in
  // den großen Batch gequetscht, um den Destructure dort nicht fragil zu
  // machen. Der Gelöst-Zustand ist dauerhaft (scope=''), das Rätsel-Item
  // zeigt sich nur, solange seine Welt die aktive Klassenwelt ist.
  const { data: riddleSolves } = await supabase
    .from('quest_riddle_solutions')
    .select('riddle_key')
    .eq('student_id', user.id)
  // as-Cast, weil die neue Tabelle noch nicht in den generierten Supabase-
  // Typen steht (gleiches Muster wie andere frische Tabellen im Projekt).
  const solvedRiddleKeys = new Set((riddleSolves ?? []).map(r => (r as { riddle_key: string }).riddle_key))
  // Splitter-Rätsel (welten-übergreifend, zweistufig) erst zeigen, wenn der
  // Splitter in der Story aufgetaucht ist (ab Schatzsuche); Stufe 2 erst nach
  // Stufe 1 (siehe activeRiddles/requires in lib/riddles.ts).
  const riddleProp = activeRiddles(getSeasonTheme(currentSeason).icon, splitterFound(getSeasonTheme(currentSeason).name), solvedRiddleKeys, getSeasonTheme(currentSeason).name)
    .map(r => ({ riddle: r, solved: solvedRiddleKeys.has(r.key) }))

  // ─── QUESTS (Wochen-Vorrat, siehe lib/quests.ts) ─────────────────────────
  const choiceByTemplate = new Map((myChoices ?? []).map(c => [c.template_key, c.choice_key]))

  const weekHw = allHwForStreak.filter(h => h.due_date >= weekStart && h.due_date <= weekEnd)
  // Die Gilde ist eine Gruppe: ihr Aufgabenpool darf nicht davon abhängen,
  // wer gerade draufschaut. Deshalb klassenweit statt eigengefiltert.
  const weekHwClass = homeworkAll.filter(h => h.due_date >= weekStart && h.due_date <= weekEnd)
  const questCtx = buildQuestContext({
    weekStart,
    weekEnd,
    today,
    studentId: user.id,
    allHomework: allHwForStreak,
    ownCompletions: completions ?? [],
    confirmedHomeworkIds: confirmedByStudentS.get(user.id) ?? new Set(),
    reminders: upcomingReminders,
    viewedReminderIds: new Set(myViewedIds),
    events: upcomingEvents,
    dutyDoneCount,
    currentStreakLength: streak,
  })
  const feasibility = buildFeasibility(questCtx, !!myDuty)
  const activeQuestKeys = defaultWeeklyTemplateKeys(activeClassId, weekStart, 3, feasibility, recentTemplateKeys(activeClassId, weekStart, 3, feasibility))
  const quests: QuestResult[] = activeQuestKeys
    .map(key => findQuestTemplate(key))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map(t => computeQuestProgress(t, questCtx, choiceByTemplate.get(t.key)))

  // ─── WOCHEN-PULS (kollektive + dynamische Norm statt statischer %-Norm) ───
  // Neugestaltung des früheren Social-Proof-Banners: statt eines statischen
  // deskriptiven Prozentwerts ("X % deiner Klasse …"), der bei niedrigem Stand
  // laut Norm-Forschung ins Gegenteil kippt (Bumerang-Effekt, Schultz et al.
  // 2007; Cialdini et al. 2006), zwei nicht-vergleichende Signale:
  //  • total = diese Woche GEMEINSAM erledigte HÜ (monotoner Sammel-Wert ohne
  //    Nenner → kann nie "keiner macht mit" sagen, kollektiv statt Einzel-
  //    vergleich, deckt sich mit Hebel 1/Prinzip 1).
  //  • today = heute davon dazugekommen → Momentum/dynamische Norm (Sparkman &
  //    Walton 2017: wirkt gerade dann, wenn der statische Stand niedrig ist).
  // Kleinstklassen-Riegel (>=3) bleibt vorsichtshalber, obwohl ein reiner
  // Output-Zähler ohnehin keine Einzelperson verrät.
  const weekHwIdSet = new Set(weekHw.map(h => h.id))
  const weekCompletions = (allCompletionsStudent ?? []).filter(c => weekHwIdSet.has(c.homework_id))
  const classSize = (allStudents ?? []).length
  const weekPulse = classSize >= 3
    ? {
        total: weekCompletions.length,
        today: weekCompletions.filter(c => {
          const at = (c as { completed_at?: string | null }).completed_at
          return at ? localDateOf(at) === todayLocal() : false
        }).length,
      }
    : null

  // ─── HELDENBUCH (eigene Meilensteine, keine Klasse-Ansicht) ──────────────
  // myMilestones kommt bereits aus dem gebündelten Batch weiter oben.

  // ─── GILDEN (Phase 3): kooperative Wochen-Quest in Kleingruppe ──────────
  // Komplett aus bereits geladenen Daten berechnet, keine neue Query.
  const allStudentIds = (allStudents ?? []).map(s => s.id)
  const guilds = assignGuilds(activeClassId, currentSeason, allStudentIds)
  const myGuild = findMyGuild(guilds, user.id)

  let guildSection: { guild: Guild; members: GuildMember[]; quest: GuildQuestResult } | null = null
  if (myGuild) {
    const doneByStudentAll = new Map<string, Set<string>>()
    const confirmedByStudentAll = new Map<string, Set<string>>()
    for (const c of allCompletionsStudent ?? []) {
      if (!doneByStudentAll.has(c.student_id)) doneByStudentAll.set(c.student_id, new Set())
      doneByStudentAll.get(c.student_id)!.add(c.homework_id)
      if ((c as any).confirmed_by_parent_at) {
        if (!confirmedByStudentAll.has(c.student_id)) confirmedByStudentAll.set(c.student_id, new Set())
        confirmedByStudentAll.get(c.student_id)!.add(c.homework_id)
      }
    }
    // Machbarkeit JE GILDE (siehe streaks/page.tsx).
    const guildFeasibility = {
      hasWeekHomework: weekHwClass.length > 0,
      hasWeekDuty: myGuild.memberIds.some(id => dutyAssignedStudents.has(id)),
    }
    const guildTemplate = findGuildQuestTemplate(weeklyGuildQuestKey(activeClassId, weekStart, guildFeasibility))
    if (guildTemplate) {
      const guildQuest = computeGuildQuestProgress(guildTemplate, myGuild, {
        weekHomework: weekHwClass,
        doneByStudent: doneByStudentAll,
        confirmedByStudent: confirmedByStudentAll,
        dutyDayCountByStudent: dutyDayCounts,
        dutyAssignedStudents,
      })
      const members: GuildMember[] = (allStudents ?? [])
        .filter(s => myGuild.memberIds.includes(s.id))
        .map(s => ({
          id: s.id,
          full_name: s.full_name,
          avatar_color: s.avatar_color ?? '#0F8A82',
          avatar_seed: s.avatar_seed ?? null,
          avatar_hair_color: s.avatar_hair_color ?? null,
          avatar_skin_color: s.avatar_skin_color ?? null,
        }))
      guildSection = { guild: myGuild, members, quest: guildQuest }
    }
  }

  // ─── ERFOLGE (Heldenbuch-Statistik) ───────────────────────────────────────
  // homeworkAll, nicht die eigene Liste: das Klassenziel ist für alle
  // dieselbe Zahl. Gefiltert sähe jedes Kind mit einer Ausnahme einen
  // anderen, zu niedrigen Klassenfortschritt.
  const classGoalDoneValue = countClassGoalDone(homeworkAll, allCompletionsStudent ?? [])
  // Ohne gesetztes Monatsziel greift ein berechneter Vorschlag, damit die
  // Erzählebene nie ausfällt (siehe lib/classGoal.ts suggestGoalTarget).
  const suggestedTarget = classGoal ? null : suggestGoalTarget(homeworkAll, (allStudents ?? []).map(s => s.id), currentSeason)
  const effectiveGoal: { target: number; reward: string | null; isSuggested: boolean } | null =
    classGoal
      ? { target: classGoal.target, reward: classGoal.reward, isSuggested: false }
      : suggestedTarget !== null
        ? { target: suggestedTarget, reward: null, isSuggested: true }
        : null
  // Bewusst gegen das ECHTE Ziel, nicht gegen den Vorschlag: ein Erfolg, den
  // niemand gesetzt hat, wäre kein Erfolg.
  const classGoalReached = !!classGoal && classGoalDoneValue >= classGoal.target
  const themeNow = getSeasonTheme(currentSeason)
  const stageNow = effectiveGoal
    ? currentStageIndex(Math.min(100, Math.round((classGoalDoneValue / effectiveGoal.target) * 100)), themeNow.stages.length)
    : -1
  const newAchievements = collectAchievements({
    studentId: user.id,
    weekStart,
    season: currentSeason,
    quests,
    guildQuest: guildSection?.quest ?? null,
    classGoalReached,
    world: worldStoryMoments(themeNow, stageNow),
  })
  if (newAchievements.length > 0) {
    // Fehlertolerant: schlägt z.B. in der Lehrer-Vorschau-als-Schüler-Funktion
    // fehl (RLS prüft den echten auth.uid(), nicht das vorgeschaute Profil,
    // Supabase gibt dann {error} zurück statt zu werfen) — reine Bonus-
    // Statistik, das Ergebnis wird bewusst nicht geprüft/geworfen.
    await supabase.from('achievements').upsert(newAchievements as never, { onConflict: 'student_id,kind,key,period', ignoreDuplicates: true })
  }
  // Frischer Read nach dem Upsert, damit gerade neu vergebene Erfolge sofort
  // mitgezählt werden. recentNudges (Botenfeder) kommt bereits aus dem
  // gebündelten Batch weiter oben — lokales Datum per String-Slice statt
  // DB-seitigem gte-Zeitbereich verglichen (created_at ist UTC, ein naiver
  // "heute 00:00"-String wäre nahe Mitternacht in Europe/Vienna falsch) —
  // siehe sendParentNudge.ts.
  const { data: allMyAchievements } = await supabase.from('achievements').select('kind,key,period,achieved_at').eq('student_id', user.id)
  const achievementCounts = countAchievements(allMyAchievements ?? [])
  const myConfirmedIdsForNudge = confirmedByStudentS.get(user.id) ?? new Set<string>()
  const pendingConfirmationCount = [...doneIds].filter(id => !myConfirmedIdsForNudge.has(id)).length
  const nudgeSentToday = (recentNudges ?? []).some(n => localDateOf(n.created_at) === todayLocal())

  // currentThemeName wird schon hier gebraucht (Splitter-Zeichen im
  // Rucksack) und weiter unten nochmal fürs Heldenbuch/Mein Guide — eine
  // Berechnung statt zwei.
  const currentThemeName = getSeasonTheme(currentSeason).name
  // Etappen-Index der laufenden Welt — bestimmt, ob das Splitter-Zeichen
  // dieser Welt schon erwacht ist (siehe awakenedSignCount).
  const currentStage = effectiveGoal
    ? currentStageIndex(Math.min(100, Math.round((classGoalDoneValue / effectiveGoal.target) * 100)), getSeasonTheme(currentSeason).stages.length)
    : -1

  // Schon gezeigte Erwerbs-Momente (siehe NewItemAnnounce) — eigene kleine
  // Query auf den Primärschlüssel, gleiches Muster wie quest_riddle_solutions
  // oben statt den großen Batch-Destructure fragiler zu machen.
  const { data: seenItems, error: seenItemsError } = await supabase
    .from('rucksack_item_seen')
    .select('item_key')
    .eq('student_id', user.id)

  const rucksack = {
    currentThemeName,
    broken,
    jokerAvailable,
    jokerUsedThisSeason,
    crystalAvailable,
    crystalUsedThisSeason,
    pendingConfirmationCount,
    nudgeSentToday,
    veteranEarned: (myMilestones ?? []).some(m => m.milestone >= VETERAN_MILESTONE),
    confirmedStreak,
    totalAchievements: achievementCounts.quest + achievementCounts.guild_quest + achievementCounts.class_goal,
    guildName: guildSection?.guild.name ?? null,
    parentConfirmStreak: confirmedStreak,
    nextStepHint: quests.find(q => !q.done)?.template.title ?? null,
    classGoalTarget: effectiveGoal?.target ?? null,
    classGoalDone: classGoalDoneValue,
    splitterFound: splitterFound(currentThemeName),
    awakenedSignCount: awakenedSignCount(currentThemeName, currentStage),
    // as-Cast, weil die neue Tabelle noch nicht in den generierten Supabase-
    // Typen steht (gleiches Muster wie andere frische Tabellen im Projekt).
    seenItemKeys: seenItemsError ? null : (seenItems ?? []).map(r => (r as { item_key: string }).item_key),
  }

  // ─── HELDENBUCH: stille Anerkennung + Chronik (siehe lib/heldenbuch.ts) ───
  // Mein Guide: persönliche Wahl (falls freigeschaltet) statt Guide der
  // aktuellen Klassenwelt — siehe app/actions/saveGuidePreference.ts.
  const preferredGuideIcon = (profile as { preferred_guide_icon?: string | null }).preferred_guide_icon ?? null
  const effectiveGuideIcon = preferredGuideIcon && isArcUnlocked(preferredGuideIcon, currentThemeName)
    ? preferredGuideIcon
    : getSeasonTheme(currentSeason).icon
  const guideNote = buildGuideNote({
    openHomeworkCount: homeworkWithStatus.filter(h => !h.done).length,
    dutyName: myDuty?.duty_name ?? null,
    dutyKeptUp: keptUpStudents.has(user.id),
    confirmedStreak,
    broken,
    questsDone: quests.filter(q => q.done).length,
    questsTotal: quests.length,
  }, effectiveGuideIcon)
  const chronicle = buildChronicle({
    milestones: myMilestones ?? [],
    shieldUses: (freezesS ?? []).filter(f => f.student_id === user.id).map(f => ({ created_at: f.created_at })),
    crystalUses: (extensionsS ?? []).filter(e => e.student_id === user.id).map(e => ({ created_at: e.created_at })),
    achievements: allMyAchievements ?? [],
    brokenNow: broken,
    today,
  })

  return (
    <StudentHome
      fullName={profile.full_name}
      userId={user.id}
      classId={activeClassId}
      allHomework={homeworkWithStatus}
      reminders={upcomingReminders}
      myViewedIds={myViewedIds}
      upcomingEvents={upcomingEvents}
      upcomingEventCount={upcomingEventCount ?? upcomingEvents.length}
      myDuties={myDuties}
      dutyConfirmableUntil={confirmableWeekday(dutyWeekStart)}
      isPreview={isPreview}
      streak={streak}
      confirmedStreak={confirmedStreak}
      broken={broken}
      pendingMilestone={pendingMilestone}
      classGoal={effectiveGoal}
      classGoalDone={classGoalDoneValue}
      season={currentSeason}
      quests={quests}
      questWeekStart={weekStart}
      riddles={riddleProp}
      weekPulse={weekPulse}
      guideNote={guideNote}
      noteGuideIcon={effectiveGuideIcon}
      preferredGuideIcon={preferredGuideIcon}
      chronicle={chronicle}
      guildSection={guildSection}
      achievementCounts={achievementCounts}
      rucksack={rucksack}
      adventureUnlocked={adventureUnlocked()}
    />
  )
}
