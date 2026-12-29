import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import Constants from "expo-constants";
import { colors, radius, space, type } from "@academy/design-tokens";
import { clearSession, readSession } from "../src/storage/session";
import { useSession } from "../src/state/session";
import { authenticatedFetch, signOut as revokeSession } from "../src/api";
import { BrandMark } from "../src/components/brand-mark";
import { fontFamily } from "../src/components/fonts";
import { canUseMobileWorkspace, webWorkspaceMessage } from "../src/mobile-access";
import { enqueueMarkDraft, pendingMarkDrafts, recordMarkDraftAttempt, removeMarkDraft } from "../src/storage/database";
import type { MarkDraft } from "@academy/offline-sync";

type Member = { id?: string; tenantId?: string; fullName: string; email: string; role: string; mustResetPassword: boolean };
type OverviewCard = { key: string; label: string; value: number | null; note: string };
type MobileRow = {
  id: string; matricule?: string; fullName?: string; email?: string; role?: string; class?: string | null; academicYear?: string | null;
  enrollmentId?: string | null; sectionId?: string | null; classId?: string | null; academicYearId?: string | null;
  customFields?: { previousSchool?: string; birthDate?: string; needsTransport?: boolean } | null;
  name?: string; level?: string; classTeacher?: string | null; learnerCount?: number; subjects?: string[]; className?: string; subjectName?: string;
  coefficient?: number; maxMark?: number; assessments?: { id: string; name: string; maxMark: number; periodName: string; marksEntered: number }[];
  schoolClass?: { name: string }; period?: { name: string; academicYear: { name: string } };
  status?: string; submittedAt?: string | null; approvedAt?: string | null; publishedAt?: string | null; studentName?: string; summary?: { overallPercent: number | null; overallGrade: string | null; passedSubjects: number; assessedSubjects: number; promotionEligible: boolean; honourRoll?: boolean; comments?: { en: string | null; fr: string | null } } | null; marks?: { subject: string; assessment: string; score: number | null; competencyCode?: string | null; status: string }[];
};
type LinkedChild = { id: string; matricule: string; fullName: string; class: string | null; academicYear: string | null };
type Tab = { key: string; label: string; icon: string };
const roleTabs: Record<string, Tab[]> = {
  TEACHER: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "classes", label: "Classes", icon: "▤" },
    { key: "marks", label: "Marks", icon: "✎" }, { key: "results", label: "Results", icon: "▥" },
  ],
  SCHOOL_ADMIN: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "people", label: "People", icon: "♙" },
    { key: "marks", label: "Marks", icon: "✎" }, { key: "results", label: "Results", icon: "▥" }, { key: "academics", label: "Academics", icon: "▤" }, { key: "fees", label: "Fees", icon: "XAF" },
  ],
  PRINCIPAL: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "people", label: "People", icon: "♙" },
    { key: "results", label: "Results", icon: "▥" }, { key: "academics", label: "Academics", icon: "▤" },
  ],
  EXAM_OFFICER: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "academic-work", label: "Academic work", icon: "▤" },
    { key: "students", label: "Students", icon: "♙" }, { key: "results", label: "Results", icon: "▥" },
  ],
  BURSAR: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "students", label: "Students", icon: "♙" },
    { key: "fees", label: "Fees", icon: "XAF" },
  ],
  PARENT: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "results", label: "Results", icon: "▥" },
  ],
};

const roleNames: Record<string, string> = {
  SCHOOL_ADMIN: "School administrator", PRINCIPAL: "Principal", EXAM_OFFICER: "Exam officer", TEACHER: "Teacher", BURSAR: "Bursar", PARENT: "Parent",
};

function titleFor(key: string, role: string) {
  const titles: Record<string, string> = {
    home: "Home", classes: "My classes", marks: "Marks entry", results: "Results", profile: "My profile",
    people: "People", academics: "Academic setup", more: "More", "academic-work": "Academic work",
    students: "Students", documents: "Documents", fees: "School fees", account: "Account", reports: "Report cards",
  };
  return titles[key] ?? roleNames[role] ?? "School workspace";
}

function summaryFor(key: string, role: string) {
  if (key === "home") {
    const descriptions: Record<string, string> = {
      TEACHER: "Your assigned classes, mark entry and result updates in one place.",
      SCHOOL_ADMIN: "Keep an eye on students, academic setup and result approvals.",
      PRINCIPAL: "Review school progress and the result work waiting for your decision.",
      EXAM_OFFICER: "Review assessment coverage, calculations and documents.",
      BURSAR: "Look up learner accounts and keep school fee records organized.",
      PARENT: "See approved updates and available results for your child.",
    };
    return descriptions[role] ?? "Your school tasks and updates.";
  }
  const descriptions: Record<string, string> = {
    classes: "Your assigned class and subject offerings are shown here.",
    marks: "Choose an assigned class, subject and assessment to enter marks. Drafts must remain recoverable while offline.",
    results: role === "TEACHER" ? "Review your submitted marks and results your school has published." : role === "PARENT" ? "View results the school has published for your linked child." : "Review the result runs and approvals available to your role.",
    profile: "Your school account and teaching assignments.", settings: "Your profile, language and school result updates.", people: "Find the student and staff records your school has authorized you to access.",
    academics: "Review the academic year, periods, classes, subjects and assignments.",
    more: "School tools and account settings available to your role.",
    "academic-work": "Review assigned assessments, marks completeness and calculation checks.",
    students: "Search the learners you are allowed to view.", documents: "Open authorized result documents and report previews.",
    fees: "Search learner balances and record payments received by the school.", account: "Your account, language and sign-in settings.",
    reports: "Open report cards made available by the school for your child.",
  };
  return descriptions[key] ?? "School information for your account.";
}

export default function WorkspaceScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const tablet = width >= 760;
  const clear = useSession((state) => state.clear);
  const setSession = useSession((state) => state.setSession);
  const tenantSlug = useSession((state) => state.tenantSlug);
  const [member, setMember] = useState<Member | null>(null);
  const [overview, setOverview] = useState<OverviewCard[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "web-only" | "coverage-blocked">("loading");
  const [selected, setSelected] = useState("home");
  const [query, setQuery] = useState("");
  const initials = useMemo(() => member?.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() ?? "ST", [member?.fullName]);

  const load = useCallback(async () => {
    const session = await readSession();
    if (!session) { router.replace("/"); return; }
    const { response, session: activeSession } = await authenticatedFetch("/v1/auth/school/me", session);
    if (!response.ok) { const denial = await response.json().catch(() => ({})) as { code?: string }; setStatus(denial.code === "SUBSCRIPTION_COVERAGE_REQUIRED" ? "coverage-blocked" : "error"); return; }
    const data = await response.json() as { data: Member };
    if (!canUseMobileWorkspace(data.data.role) || !roleTabs[data.data.role]) {
      await clearSession();
      clear();
      setMember(data.data);
      setStatus("web-only");
      return;
    }
    setSession(activeSession?.tenantSlug ?? session.tenantSlug, data.data);
    setMember(data.data);
    if (activeSession) {
      const { response: overviewResponse } = await authenticatedFetch("/v1/mobile/overview", activeSession);
      if (overviewResponse.status === 403) { const denial = await overviewResponse.json().catch(() => ({})) as { code?: string }; if (denial.code === "SUBSCRIPTION_COVERAGE_REQUIRED") { setStatus("coverage-blocked"); return; } }
      if (overviewResponse.ok) {
        const overviewData = await overviewResponse.json() as { data: { cards: OverviewCard[] } };
        setOverview(overviewData.data.cards);
      }
    }
    setStatus("ready");
  }, [clear, router, setSession]);

  useEffect(() => { void load().catch(() => setStatus("error")); }, [load]);
  useEffect(() => { if (status === "ready" && !tenantSlug) router.replace("/"); }, [router, status, tenantSlug]);

  async function signOut() {
    const session = await readSession();
    if (session) await revokeSession(session);
    else await clearSession();
    clear();
    router.replace("/");
  }
  function confirmSignOut() {
    const french = i18n.language.startsWith("fr");
    Alert.alert(t("signOut"), french ? "Voulez-vous vous déconnecter de votre compte scolaire ?" : "Do you want to sign out of your school account?", [
      { text: french ? "Annuler" : "Cancel", style: "cancel" },
      { text: t("signOut"), style: "destructive", onPress: () => { void signOut(); } },
    ]);
  }

  if (status === "loading") return <View style={styles.loading}><ActivityIndicator color={colors.forest} accessibilityLabel={t("loadingWorkspace")} /></View>;
  if (status === "error" || status === "web-only" || status === "coverage-blocked") return (
    <View style={styles.canvas}>
      <View style={styles.errorPane}>
        <BrandMark size={44} />
        <Text style={styles.heading}>{status === "web-only" ? "Use the web workspace" : status === "coverage-blocked" ? "Subscription coverage required" : t("sessionUnavailable")}</Text>
        <Text style={styles.sub}>{status === "web-only" ? webWorkspaceMessage : status === "coverage-blocked" ? "This institution does not have active subscription coverage. Contact SoftTech support." : t("sessionUnavailableHint")}</Text>
        {status === "error" && <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => { setStatus("loading"); void load().catch(() => setStatus("error")); }}><Text style={styles.secondaryButtonText}>{i18n.language.startsWith("fr") ? "Réessayer" : "Try again"}</Text></Pressable>}
        <Pressable accessibilityRole="button" style={styles.button} onPress={confirmSignOut}><Text style={styles.buttonText}>{t("returnToFinder")}</Text></Pressable>
      </View>
    </View>
  );

  const role = member?.role ?? "TEACHER";
  const tabs = roleTabs[role] ?? roleTabs.TEACHER!;
  const activeTitle = selected === "settings" ? "Profile & settings" : titleFor(selected, role);
  const roleName = roleNames[role] ?? role.replaceAll("_", " ");
  return (
    <View style={styles.canvas}>
      <View style={[styles.frame, tablet && styles.frameTablet]}>
        <View style={[styles.topbar, tablet && styles.topbarTablet]}>
          <View style={styles.brandLine}>
            <BrandMark size={40} />
            <View><Text style={styles.brand}>{t("brand")}</Text><Text style={styles.brandCaption}>{tenantSlug?.replaceAll("-", " ") ?? t("appDescription")}</Text></View>
          </View>
          <View style={styles.topActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Open profile and settings" onPress={() => setSelected("settings")} style={styles.settingsButton}><View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View><Text style={styles.settingsLabel}>Settings</Text></Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={[styles.scroll, tablet && styles.scrollTablet]} keyboardShouldPersistTaps="handled">
          <View style={[styles.content, tablet && styles.contentTablet]}>
            <View style={styles.pageHeadingRow}>
              <View style={styles.pageHeadingText}>
                <Text style={styles.eyebrow}>{roleName}</Text>
                <Text style={[styles.heading, tablet && styles.headingTablet]}>{selected === "home" ? `Welcome, ${member?.fullName.split(" ")[0] ?? ""}` : activeTitle}</Text>
                <Text style={styles.sub}>{selected === "home" ? member?.email : summaryFor(selected, role)}</Text>
              </View>
            </View>

            {member?.mustResetPassword && <View style={styles.warning}><Text style={styles.warningTitle}>{t("passwordResetRequired")}</Text><Text style={styles.cardBody}>Contact your school administrator before continuing with protected records.</Text></View>}

            {selected === "home" ? <HomeContent role={role} cards={overview} member={member!} tenantSlug={tenantSlug} onSelect={setSelected} /> : <ModuleContent role={role} tab={selected} member={member!} tenantSlug={tenantSlug} language={i18n.language} onLanguageChange={() => void i18n.changeLanguage(i18n.language === "en" ? "fr" : "en")} query={query} onQuery={setQuery} onSelect={setSelected} onSignOut={confirmSignOut} />}
          </View>
        </ScrollView>

        <View style={[styles.tabBar, tablet && styles.tabBarTablet]} accessibilityRole="tablist">
          {tabs.map((tab) => {
            const active = tab.key === selected;
            return <Pressable key={tab.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: active }} onPress={() => setSelected(tab.key)} style={[styles.tab, active && styles.tabActive]}>
              <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{tab.icon}</Text>
              <Text numberOfLines={1} style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </Pressable>;
          })}
        </View>
      </View>

    </View>
  );
}

function HomeContent({ role, cards, member, tenantSlug, onSelect }: { role: string; cards: OverviewCard[]; member: Member; tenantSlug: string | null; onSelect: (key: string) => void }) {
  if (role === "PARENT") return <FamilyHome member={member} tenantSlug={tenantSlug} onSelect={onSelect} />;
  return <>
    <View style={styles.statsGrid}>{cards.map((card) => <View key={card.key} style={styles.statCard}><Text style={styles.statLabel}>{card.label}</Text><Text style={[styles.statValue, card.value === null && styles.statValueText]}>{card.value === null ? "Not configured" : card.value.toLocaleString()}</Text><Text style={styles.statNote}>{card.note}</Text></View>)}</View>
    <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{role === "PARENT" ? "Child updates" : role === "TEACHER" ? "Teaching overview" : role === "BURSAR" ? "Fee work" : "School overview"}</Text><Text style={styles.sectionHint}>{role === "PARENT" ? "Published results and school notices for your linked child." : role === "TEACHER" ? "Your assigned classes and marks that still need attention." : role === "BURSAR" ? "Learner lookup and school fee tasks." : "Use the tabs below to open records and work assigned to your role."}</Text></View>
  </>;
}

function FamilyHome({ member, tenantSlug, onSelect }: { member: Member; tenantSlug: string | null; onSelect: (key: string) => void }) {
  const { t } = useTranslation();
  const [children, setChildren] = useState<LinkedChild[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/mobile/children", session);
      if (!response.ok) throw new Error("Could not load linked children.");
      const result = await response.json() as { data: LinkedChild[] };
      if (!cancelled) setChildren(result.data);
    }).catch(() => { if (!cancelled) setChildren([]); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);
  return <View style={styles.familyHome}>
    <View style={styles.familyWelcome}><Text style={styles.familyEyebrow}>{t("familyEyebrow")}</Text><Text style={styles.familyTitle}>{t("familyTitle")}</Text><Text style={styles.familyCopy}>{t("familyCopy")}</Text></View>
    <View style={styles.familySectionHead}><Text style={styles.sectionTitle}>{t("linkedChildren")}</Text><Text style={styles.familyCount}>{loading ? "…" : `${children.length} ${t(children.length === 1 ? "child" : "children")}`}</Text></View>
    {loading ? <ActivityIndicator color={colors.forest} accessibilityLabel={t("loadingWorkspace")} /> : children.length ? children.map((child) => <View key={child.id} style={styles.childCard}><View style={styles.childAvatar}><Text style={styles.childAvatarText}>{child.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text></View><View style={styles.childCopy}><Text style={styles.childName}>{child.fullName}</Text><Text style={styles.childMeta}>{[child.class, child.academicYear, child.matricule].filter(Boolean).join(" · ")}</Text><Text style={styles.childStatus}>{t("familyResultsHint")}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`${t("results")} · ${child.fullName}`} onPress={() => onSelect("results")} style={styles.childAction}><Text style={styles.childActionText}>{t("reports")}</Text></Pressable></View>) : <View style={styles.profileCard}><Text style={styles.emptyTitle}>{t("familyEmptyTitle")}</Text><Text style={styles.emptyBody}>{t("familyEmptyBody")}</Text></View>}
    <View style={styles.familySchool}><Text style={styles.familySchoolLabel}>{t("familyInstitution")}</Text><Text style={styles.familySchoolName}>{tenantSlug?.replaceAll("-", " ") ?? "School account"}</Text><Text style={styles.familyCopy}>{member.fullName}. {t("familyPrivacy")}</Text></View>
  </View>;
}

function ModuleContent({ role, tab, member, tenantSlug, language, onLanguageChange, query, onQuery, onSelect, onSignOut }: { role: string; tab: string; member: Member; tenantSlug: string | null; language: string; onLanguageChange: () => void; query: string; onQuery: (value: string) => void; onSelect: (key: string) => void; onSignOut: () => void }) {
  const { t } = useTranslation();
  const [records, setRecords] = useState<MobileRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [listStatus, setListStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [peopleView, setPeopleView] = useState<"students" | "staff">("students");
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [resultUpdates, setResultUpdates] = useState<MobileRow[]>([]);
  const [linkedChildren, setLinkedChildren] = useState<LinkedChild[]>([]);
  const [activeChild, setActiveChild] = useState<string>("all");
  const [contextOptions, setContextOptions] = useState<ResultOptions | null>(null);
  const [sectionFilter, setSectionFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  useEffect(() => { setSelectedAssessmentId(null); }, [tab]);
  useEffect(() => {
    if (role !== "PARENT") return;
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) return;
      const { response } = await authenticatedFetch("/v1/mobile/children", session);
      if (!response.ok) return;
      const result = await response.json() as { data: LinkedChild[] };
      if (!cancelled) { setLinkedChildren(result.data); setActiveChild((current) => current === "all" || result.data.some((child) => child.fullName === current) ? current : "all"); }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [role]);
  useEffect(() => {
    if (role === "PARENT") { setContextOptions(null); return; }
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) return;
      const { response } = await authenticatedFetch("/v1/results/options", session);
      if (!response.ok) return;
      const result = await response.json() as { data?: ResultOptions };
      if (!cancelled && result.data) setContextOptions(result.data);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [role]);
  const isList = ["students", "people", "classes", "academics", "academic-work", "documents", "reports", "marks", "results"].includes(tab);
  const listTab = ["students", "people", "classes", "academics", "academic-work", "marks", "results"].includes(tab);
  useEffect(() => {
    if (!listTab) { setRecords([]); setListStatus("idle"); return; }
    let cancelled = false;
    setRecords([]);
    setPage(1);
    setListStatus("loading");
    void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => {
      if (cancelled) return;
      setRecords(result.data);
      setTotalPages(result.pagination.totalPages);
      setListStatus("ready");
    }).catch(() => { if (!cancelled) setListStatus("error"); });
    return () => { cancelled = true; };
  }, [classFilter, listTab, peopleView, query, sectionFilter, tab, yearFilter]);
  useEffect(() => {
    if (tab !== "settings" || role === "BURSAR") { setResultUpdates([]); return; }
    let cancelled = false;
    void loadMobilePage("results", "", 1, peopleView).then((result) => {
      if (!cancelled) setResultUpdates(result.data.filter((item) => item.status === "PUBLISHED").slice(0, 1));
    }).catch(() => { if (!cancelled) setResultUpdates([]); });
    return () => { cancelled = true; };
  }, [peopleView, role, tab]);

  async function loadMore() {
    if (page >= totalPages || listStatus === "loading") return;
    setListStatus("loading");
    try {
      const result = await loadMobilePage(tab, query, page + 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter });
      setRecords((current) => [...current, ...result.data]);
      setPage(result.pagination.page);
      setTotalPages(result.pagination.totalPages);
      setListStatus("ready");
    } catch { setListStatus("error"); }
  }
  const readOnlyNote = tab === "marks" ? "Only classes and assessments assigned to you can be edited. Approved results stay locked." : tab === "results" ? "Only result actions granted to your school role are available. Approval and publication require an online connection." : tab === "fees" ? "The school records payments received outside this app. This view does not process payments." : "Records are always scoped to your institution and role.";
  return <>
    {tab === "fees" && <MobileFeeLedger role={role} />}
    {tab === "people" && <View style={styles.peopleSwitch}>{(["students", "staff"] as const).map((view) => <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected: peopleView === view }} onPress={() => { setPeopleView(view); onQuery(""); }} style={[styles.peopleSwitchButton, peopleView === view && styles.peopleSwitchButtonActive]}><Text style={[styles.peopleSwitchText, peopleView === view && styles.peopleSwitchTextActive]}>{view === "students" ? "Students" : "Staff"}</Text></Pressable>)}</View>}
    {isList && ["students", "people"].includes(tab) && <View style={styles.searchBox}><Text style={styles.searchGlyph}>⌕</Text><TextInput value={query} onChangeText={onQuery} placeholder="Search this list" placeholderTextColor={colors.muted} style={styles.searchInput} accessibilityLabel="Search this list" /></View>}
    {(tab === "students" || (tab === "people" && peopleView === "students")) && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StudentCreator onCreated={() => { void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}
    {tab === "people" && peopleView === "staff" && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StaffCreator onCreated={() => { void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}
    {listTab && tab === "results" && role === "PARENT" && <View style={styles.familyChildPicker}><Text style={styles.familyPickerLabel}>{t("showingReportsFor")}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: activeChild === "all" }} onPress={() => setActiveChild("all")} style={[styles.childChip, activeChild === "all" && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === "all" && styles.childChipTextActive]}>{t("allChildren")}</Text></Pressable>{linkedChildren.map((child) => <Pressable key={child.id} accessibilityRole="button" accessibilityState={{ selected: activeChild === child.fullName }} onPress={() => setActiveChild(child.fullName)} style={[styles.childChip, activeChild === child.fullName && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === child.fullName && styles.childChipTextActive]}>{child.fullName}</Text></Pressable>)}</ScrollView></View>}
    {listTab && !(tab === "people" && peopleView === "staff") && contextOptions && role !== "PARENT" && <View style={styles.profileCard}><Text style={styles.familyPickerLabel}>Section</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: !sectionFilter }} onPress={() => { setSectionFilter(""); setClassFilter(""); setYearFilter(""); }} style={[styles.childChip, !sectionFilter && styles.childChipActive]}><Text style={[styles.childChipText, !sectionFilter && styles.childChipTextActive]}>All sections</Text></Pressable>{contextOptions.sections.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: sectionFilter === item.id }} onPress={() => { setSectionFilter(item.id); setClassFilter(""); setYearFilter(""); }} style={[styles.childChip, sectionFilter === item.id && styles.childChipActive]}><Text style={[styles.childChipText, sectionFilter === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Academic year</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: !yearFilter }} onPress={() => setYearFilter("")} style={[styles.childChip, !yearFilter && styles.childChipActive]}><Text style={[styles.childChipText, !yearFilter && styles.childChipTextActive]}>All years</Text></Pressable>{contextOptions.academicYears.filter((item) => !sectionFilter || item.sectionId === sectionFilter).map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: yearFilter === item.id }} onPress={() => setYearFilter(item.id)} style={[styles.childChip, yearFilter === item.id && styles.childChipActive]}><Text style={[styles.childChipText, yearFilter === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: !classFilter }} onPress={() => setClassFilter("")} style={[styles.childChip, !classFilter && styles.childChipActive]}><Text style={[styles.childChipText, !classFilter && styles.childChipTextActive]}>All classes</Text></Pressable>{contextOptions.classes.filter((item) => !sectionFilter || item.sectionId === sectionFilter).map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classFilter === item.id }} onPress={() => setClassFilter(item.id)} style={[styles.childChip, classFilter === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classFilter === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView></View>}
    {tab === "results" && ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(role) && <ResultRunCreator onCreated={() => { void loadMobilePage("results", "", 1, peopleView).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}
    {tab === "academics" && <AcademicSectionsSummary tenantSlug={tenantSlug} />}
    {listTab && <View style={styles.recordsList}>
      {listStatus === "loading" && records.length === 0 ? <View style={styles.loadingList} accessibilityLabel="Loading records" accessibilityRole="progressbar">{[1, 2, 3].map((item) => <View key={item} style={styles.loadingRecord}><View style={styles.loadingAvatar} /><View style={styles.loadingCopy}><View style={styles.loadingLinePrimary} /><View style={styles.loadingLineSecondary} /></View></View>)}</View> : null}
      {listStatus === "error" && <View style={styles.listState}><Text style={styles.emptyTitle}>Could not load records</Text><Text style={styles.emptyBody}>Check your connection and try again.</Text><Pressable accessibilityRole="button" onPress={() => { setListStatus("loading"); void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); setListStatus("ready"); }).catch(() => setListStatus("error")); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View>}
      {listStatus === "ready" && records.length === 0 && <View style={styles.listState}><Text style={styles.emptyTitle}>{tab === "people" && peopleView === "staff" ? "No active staff found" : emptyTitle(tab)}</Text><Text style={styles.emptyBody}>{tab === "people" && peopleView === "staff" ? "Active school staff accounts will appear here." : emptyDescription(tab, role)}</Text></View>}
      {tab === "marks" && selectedAssessmentId ? <AssessmentEntry assessmentId={selectedAssessmentId} tenantId={member.tenantId ?? ""} actorId={member.id ?? ""} onBack={() => setSelectedAssessmentId(null)} /> : records.filter((record) => tab !== "results" || role !== "PARENT" || activeChild === "all" || record.studentName === activeChild).map((record) => tab === "marks" ? <View key={record.id} style={styles.offeringCard}><Text style={styles.recordTitle}>{recordTitle(record, tab, peopleView)}</Text><Text style={styles.recordMeta}>{`Coefficient ${record.coefficient ?? 1} · max ${record.maxMark ?? 20}`}</Text>{record.assessments?.length ? record.assessments.map((assessment) => <Pressable key={assessment.id} accessibilityRole="button" onPress={() => setSelectedAssessmentId(assessment.id)} style={styles.assessmentRow}><View style={styles.recordCopy}><Text style={styles.assessmentTitle}>{assessment.name}</Text><Text style={styles.recordMeta}>{assessment.periodName} · {assessment.marksEntered} marks on file · / {assessment.maxMark}</Text></View><Text style={styles.chevron}>›</Text></Pressable>) : <Text style={styles.emptyBody}>No assessments have been configured for this subject.</Text>}</View> : <View key={record.id} style={styles.recordRow}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{recordTitle(record, tab === "academics" ? "classes" : tab, peopleView)}</Text><Text style={styles.recordMeta}>{recordDescription(record, tab === "academics" ? "classes" : tab, peopleView, language)}</Text>{(tab === "students" || (tab === "people" && peopleView === "students")) && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StudentLifecycleActions student={record} onChanged={() => { void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}{tab === "people" && peopleView === "staff" && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StaffStatusAction staffId={record.id} status={record.status ?? "ACTIVE"} onChanged={() => { void loadMobilePage(tab, query, 1, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}{tab === "results" && role !== "PARENT" && <ResultRunActions runId={record.id} status={record.status ?? "DRAFT"} role={role} onRefresh={() => { void loadMobilePage("results", "", 1, peopleView).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); }).catch(() => setListStatus("error")); }} />}</View><Text style={styles.chevron}>›</Text></View>)}
      {listStatus === "error" && records.length > 0 && <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry loading more</Text></Pressable>}
      {listStatus === "ready" && page < totalPages && <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.loadMoreButton}><Text style={styles.secondaryButtonText}>Load more</Text></Pressable>}
      {listStatus === "loading" && records.length > 0 && <ActivityIndicator style={styles.listSpinner} color={colors.forest} />}
    </View>}
    {!listTab && tab !== "settings" && <View style={styles.moduleEmpty}>
      <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>{tab === "fees" ? "XAF" : tab === "marks" ? "✎" : tab === "documents" || tab === "reports" ? "▧" : "▤"}</Text></View>
      <Text style={styles.emptyTitle}>{emptyTitle(tab)}</Text>
      <Text style={styles.emptyBody}>{emptyDescription(tab, role)}</Text>
      {tab === "marks" && <Pressable accessibilityRole="button" onPress={() => onSelect("classes")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>View my classes</Text></Pressable>}
      {tab === "results" && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{readOnlyNote}</Text></View>}
    </View>}
    {tab === "settings" && <View style={styles.profileLayout}><View style={styles.profileHero}><View style={styles.profileHeroAvatar}><Text style={styles.profileHeroInitials}>{member.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text></View><View style={styles.profileHeroCopy}><Text style={styles.profileName}>{member.fullName}</Text><Text style={styles.profileDetail}>{member.email}</Text><View style={styles.rolePill}><Text style={styles.rolePillText}>{roleNames[role]}</Text></View></View></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("accountDetails")}</Text><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>{t("familyInstitution")}</Text><Text style={styles.profileDetailValue}>{tenantSlug?.replaceAll("-", " ") ?? "Current institution"}</Text></View><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>Language</Text><Text style={styles.profileDetailValue}>{language === "fr" ? "Français" : "English"}</Text></View><Pressable accessibilityRole="button" onPress={onLanguageChange} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Change language · {language === "fr" ? "EN" : "FR"}</Text></Pressable></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("resultNotifications")}</Text><Text style={styles.profileSectionTitle}>{t("latestPublishedUpdate")}</Text>{role === "BURSAR" ? <Text style={styles.emptyBody}>Result information is not part of the bursar workspace.</Text> : resultUpdates.length ? resultUpdates.map((item) => <View key={item.id} style={styles.updateRow}><Text style={styles.taskTitle}>{item.studentName ? `${item.studentName} · ` : ""}{item.schoolClass?.name} · {item.period?.name}</Text><Text style={styles.recordMeta}>Published result · {item.period?.academicYear?.name}{item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleDateString(language.startsWith("fr") ? "fr-FR" : "en-GB")}` : ""}</Text></View>) : <Text style={styles.emptyBody}>There are no published result updates for your authorized classes or linked child.</Text>}{role !== "BURSAR" && <Pressable accessibilityRole="button" onPress={() => onSelect("results")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{t("results")}</Text></Pressable>}</View><MobileSupportLinks /></View>}
    {tab === "settings" ? <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.dangerButton}><Text style={styles.dangerButtonText}>Sign out</Text></Pressable> : null}
  </>;
}

function MobileSupportLinks() {
  const extra = Constants.expoConfig?.extra as { privacyUrl?: string; supportEmail?: string } | undefined;
  const privacyUrl = extra?.privacyUrl?.trim();
  const supportEmail = extra?.supportEmail?.trim();
  if (!privacyUrl && !supportEmail) return null;
  return <View style={styles.profileCard}><Text style={styles.infoEyebrow}>Support and privacy</Text>{privacyUrl && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl).catch(() => Alert.alert("Could not open privacy information", "Check your connection and try again.")); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Privacy policy</Text></Pressable>}{supportEmail && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(`mailto:${supportEmail}`).catch(() => Alert.alert("Could not open email", `Contact ${supportEmail} from your mail app.`)); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Contact support · {supportEmail}</Text></Pressable>}</View>;
}

async function loadMobilePage(tab: string, query: string, page: number, peopleView: "students" | "staff", context: { sectionId?: string; classId?: string; academicYearId?: string } = {}) {
  const route = tab === "people" ? peopleView : tab === "students" ? "students" : tab === "classes" || tab === "academics" ? "classes" : tab === "results" ? "results" : "assignments";
  const session = await readSession();
  if (!session) throw new Error("Session ended");
  const queryString = new URLSearchParams({ page: String(page), pageSize: "20" });
  if ((tab === "students" || tab === "people") && query.trim()) queryString.set("query", query.trim());
  if (context.sectionId) queryString.set("sectionId", context.sectionId);
  if (context.classId) queryString.set("classId", context.classId);
  if (context.academicYearId) queryString.set("academicYearId", context.academicYearId);
  const { response } = await authenticatedFetch(`/v1/mobile/${route}?${queryString.toString()}`, session);
  if (!response.ok) throw new Error("Could not load school records");
  const body = await response.json() as { data: MobileRow[]; pagination: { page: number; totalPages: number } };
  return { data: body.data, pagination: body.pagination };
}

type MobileFeePayment = { id: string; amount: number; payerName: string | null; recordedByName: string | null; method: string; createdAt: string; status: string };
type MobileFeeAccount = { id: string; studentName: string; matricule: string; className: string | null; academicYear: string; amountDue: number; amountPaid: number; balance: number; currency: string; payments: MobileFeePayment[] };
function MobileFeeLedger({ role }: { role: string }) {
  const [accounts, setAccounts] = useState<MobileFeeAccount[]>([]);
  const [payer, setPayer] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canRecord = role === "SCHOOL_ADMIN" || role === "BURSAR";
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/school-workspace/fees", session);
      const result = await response.json() as { data?: MobileFeeAccount[]; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load fee accounts.");
      setAccounts(result.data);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load fee accounts."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function record(account: MobileFeeAccount) {
    setBusy(account.id); setError(""); setNotice("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch(`/v1/school-workspace/fees/accounts/${account.id}/payments`, session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount: Number(amount[account.id]), payerName: payer[account.id]?.trim(), method: "CASH" }) });
      const result = await response.json() as { data?: { receiptNumber: string }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not record payment.");
      setNotice(`Payment recorded · receipt ${result.data.receiptNumber}`);
      setAmount((current) => ({ ...current, [account.id]: "" })); setPayer((current) => ({ ...current, [account.id]: "" }));
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not record payment."); }
    finally { setBusy(""); }
  }
  const due = accounts.reduce((sum, account) => sum + account.amountDue, 0);
  const paid = accounts.reduce((sum, account) => sum + account.amountPaid, 0);
  const outstanding = accounts.reduce((sum, account) => sum + account.balance, 0);
  return <View style={{ gap: 12 }}>
    <View style={styles.profileCard}><Text style={styles.infoEyebrow}>SCHOOL FEE RECORDS</Text><Text style={styles.profileSectionTitle}>Due {due.toLocaleString()} XAF</Text><Text style={styles.recordMeta}>Recorded payments {paid.toLocaleString()} XAF · Outstanding {outstanding.toLocaleString()} XAF</Text><Text style={styles.recordMeta}>Record payments received by the school. This does not process money.</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable></View>
    {error ? <View style={styles.listState}><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : null}
    {notice ? <Text accessibilityRole="status" style={styles.recordMeta}>{notice}</Text> : null}
    {loading ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading fee accounts" /> : accounts.length === 0 ? <View style={styles.listState}><Text style={styles.emptyTitle}>No fee accounts yet</Text><Text style={styles.emptyBody}>Fee balances configured by the school will appear here.</Text></View> : accounts.map((account) => <View key={account.id} style={styles.profileCard}><Text style={styles.recordTitle}>{account.studentName} · {account.matricule}</Text><Text style={styles.recordMeta}>{account.className ?? "No active class"} · {account.academicYear}</Text><Text style={styles.profileSectionTitle}>Balance {account.balance.toLocaleString()} {account.currency}</Text><Text style={styles.recordMeta}>Due {account.amountDue.toLocaleString()} · Paid {account.amountPaid.toLocaleString()} {account.currency}</Text>{canRecord && account.balance > 0 ? <View style={{ gap: 8, marginTop: 10 }}><TextInput accessibilityLabel="Payment amount" keyboardType="decimal-pad" placeholder="Amount received" value={amount[account.id] ?? ""} onChangeText={(value) => setAmount((current) => ({ ...current, [account.id]: value }))} style={styles.searchInput} /><TextInput accessibilityLabel="Who paid" placeholder="Paid by (person or household)" value={payer[account.id] ?? ""} onChangeText={(value) => setPayer((current) => ({ ...current, [account.id]: value }))} style={styles.searchInput} /><Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(busy) || Number(amount[account.id]) <= 0 || (payer[account.id] ?? "").trim().length < 2, busy: busy === account.id }} disabled={Boolean(busy) || Number(amount[account.id]) <= 0 || (payer[account.id] ?? "").trim().length < 2} onPress={() => void record(account)} style={styles.markSaveButton}><Text style={styles.markSaveText}>{busy === account.id ? "Saving…" : "Record cash payment"}</Text></Pressable></View> : null}{account.payments.length === 0 ? <Text style={styles.emptyBody}>No payments recorded yet.</Text> : account.payments.map((payment) => <View key={payment.id} style={styles.updateRow}><Text style={styles.taskTitle}>{payment.amount.toLocaleString()} {account.currency} · {payment.status}</Text><Text style={styles.recordMeta}>Paid by {payment.payerName ?? "Payer not recorded"} · recorded by {payment.recordedByName ?? "Former or unavailable staff"}</Text><Text style={styles.recordMeta}>{new Date(payment.createdAt).toLocaleString()}</Text></View>)}</View>)}
  </View>;
}

type RosterStudent = { enrollmentId: string; studentId: string; matricule: string; fullName: string; score: number | null; competencyCode?: string | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; version: number };
type AssessmentRoster = { assessment: { id: string; maxMark: number; className: string; subjectName: string; periodName: string; academicYear: string; assessmentMode: "NUMERIC" | "COMPETENCY" | "MIXED"; policyVersion: number | null; gradingPolicy: { competencyLevels?: { code: string; label: string; rank: number; percentValue?: number }[] } | null }; locked: boolean; students: RosterStudent[] };

type ResultOptions = { sections: { id: string; name: string }[]; classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[]; periods: { id: string; name: string; academicYear: { name: string } }[] };
type AcademicSectionsSummaryData = { academicSetupReviewRequired: boolean; sections: { id: string; name: string; educationLevel: string; subsystem: string; configurationReviewed: boolean }[]; pendingBackfill: { id: string; targetType: string }[] };
function AcademicSectionsSummary({ tenantSlug }: { tenantSlug: string | null }) {
  const [data, setData] = useState<AcademicSectionsSummaryData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/academic/sections", session);
      const result = await response.json() as { data?: AcademicSectionsSummaryData; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load academic sections.");
      if (!cancelled) setData(result.data);
    }).catch((caught: unknown) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load academic sections."); });
    return () => { cancelled = true; };
  }, []);
  async function openWeb() {
    const base = process.env.EXPO_PUBLIC_SCHOOL_WEB_URL ?? "http://localhost:3000";
    const slug = tenantSlug ?? "";
    await Linking.openURL(base + "/s/" + encodeURIComponent(slug) + "/dashboard?view=Academic%20setup");
  }
  return <View style={styles.profileCard}><Text style={styles.recordTitle}>Academic sections</Text><Text style={styles.recordMeta}>Primary and secondary curricula are managed within this institution.</Text>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : !data ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading academic sections" /> : <><Text style={styles.recordMeta}>{data.sections.length} active sections · {data.pendingBackfill.length} legacy records awaiting review</Text>{data.academicSetupReviewRequired && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Some academic records need explicit section mapping before they can be used in official result runs.</Text></View>}{data.sections.map((section) => <View key={section.id} style={styles.updateRow}><Text style={styles.taskTitle}>{section.name}</Text><Text style={styles.recordMeta}>{section.educationLevel} · {section.subsystem} · {section.configurationReviewed ? "Configuration reviewed" : "Configuration review needed"}</Text></View>)}</>}<Pressable accessibilityRole="button" onPress={() => void openWeb()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Manage academic setup on web</Text></Pressable></View>;
}

type StudentCreateOptions = { classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[] };
function StudentCreator({ onCreated }: { onCreated: () => void }) {
  const [options, setOptions] = useState<StudentCreateOptions>({ classes: [], academicYears: [] });
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [matricule, setMatricule] = useState("");
  const [classId, setClassId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [previousSchool, setPreviousSchool] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [needsTransport, setNeedsTransport] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) return;
      const { response } = await authenticatedFetch("/v1/results/options", session);
      const result = await response.json() as { data?: StudentCreateOptions };
      if (response.ok && result.data && !cancelled) {
        setOptions(result.data); setClassId(result.data.classes[0]?.id ?? "");
        setAcademicYearId(result.data.academicYears.find((item) => item.active)?.id ?? result.data.academicYears[0]?.id ?? "");
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  async function create() {
    if (!givenName.trim() || !familyName.trim() || !classId || !academicYearId) { setError("Enter the learner’s name and choose a class and academic year."); return; }
    setBusy(true); setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const sectionId = options.classes.find((item) => item.id === classId)?.sectionId;
      if (!sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId) throw new Error("Choose a class and academic year in the same reviewed section.");
      const { response } = await authenticatedFetch("/v1/mobile/students", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ givenName: givenName.trim(), familyName: familyName.trim(), ...(matricule.trim() ? { matricule: matricule.trim() } : {}), classId, academicYearId, sectionId, customFields: { ...(previousSchool.trim() ? { previousSchool: previousSchool.trim() } : {}), ...(birthDate ? { birthDate } : {}), needsTransport } }) });
      const result = await response.json().catch(() => null) as { data?: { matricule: string }; message?: string } | null;
      if (!response.ok || !result?.data) throw new Error(result?.message ?? "Could not create the student record.");
      setGivenName(""); setFamilyName(""); setMatricule(""); setExpanded(false); Alert.alert("Student added", "Matricule: " + result.data.matricule); onCreated();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create the student record."); }
    finally { setBusy(false); }
  }
  return <View style={styles.profileCard}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close student form" : "Add student"}</Text></Pressable>{expanded && <View style={{ gap: 9 }}><TextInput value={givenName} onChangeText={setGivenName} placeholder="Given name" accessibilityLabel="Student given name" style={styles.searchInput} /><TextInput value={familyName} onChangeText={setFamilyName} placeholder="Family name" accessibilityLabel="Student family name" style={styles.searchInput} /><TextInput value={matricule} onChangeText={setMatricule} placeholder="Matricule (leave blank to generate)" accessibilityLabel="Optional student matricule" autoCapitalize="characters" style={styles.searchInput} /><TextInput value={previousSchool} onChangeText={setPreviousSchool} placeholder="Previous school (optional)" accessibilityLabel="Previous school" style={styles.searchInput} /><TextInput value={birthDate} onChangeText={setBirthDate} placeholder="Birth date YYYY-MM-DD" accessibilityLabel="Birth date" style={styles.searchInput} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: needsTransport }} onPress={() => setNeedsTransport((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{needsTransport ? "✓ Transport needed" : "Transport needed? No"}</Text></Pressable><Text style={styles.familyPickerLabel}>Class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Academic year</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.academicYears.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: academicYearId === item.id }} onPress={() => setAcademicYearId(item.id)} style={[styles.childChip, academicYearId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, academicYearId === item.id && styles.childChipTextActive]}>{item.name}{item.active ? " · Active" : ""}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void create()} style={styles.markSaveButton}><Text style={styles.markSaveText}>{busy ? "Saving…" : "Save student"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>}</View>;
}

function StaffCreator({ onCreated }: { onCreated: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"TEACHER" | "EXAM_OFFICER" | "BURSAR">("TEACHER");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function create() {
    setBusy(true); setError(""); setNotice("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/mobile/staff/invite", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fullName, email, role }) });
      const result = await response.json() as { temporaryPassword?: string; message?: string };
      if (!response.ok || !result.temporaryPassword) throw new Error(result.message ?? "Could not create staff account.");
      setNotice("Temporary password (copy now): " + result.temporaryPassword); setFullName(""); setEmail(""); setExpanded(false); onCreated();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create staff account."); }
    finally { setBusy(false); }
  }
  return <View style={styles.profileCard}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close staff form" : "Add staff"}</Text></Pressable>{expanded && <View style={{ gap: 9 }}><TextInput value={fullName} onChangeText={setFullName} placeholder="Full name" accessibilityLabel="Staff full name" style={styles.searchInput} /><TextInput value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Staff email" keyboardType="email-address" autoCapitalize="none" style={styles.searchInput} /><Text style={styles.familyPickerLabel}>Role: {role.replaceAll("_", " ")}</Text><View style={styles.peopleSwitch}>{(["TEACHER", "EXAM_OFFICER", "BURSAR"] as const).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: role === item }} onPress={() => setRole(item)} style={[styles.peopleSwitchButton, role === item && styles.peopleSwitchButtonActive]}><Text style={[styles.peopleSwitchText, role === item && styles.peopleSwitchTextActive]}>{item === "EXAM_OFFICER" ? "Exam officer" : item === "BURSAR" ? "Bursar" : "Teacher"}</Text></Pressable>)}</View><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy || !fullName.trim() || !email.trim()} onPress={() => void create()} style={styles.markSaveButton}><Text style={styles.markSaveText}>{busy ? "Creating…" : "Create staff account"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>}{notice ? <Text style={styles.recordMeta}>{notice}</Text> : null}</View>;
}

function StaffStatusAction({ staffId, status, onChanged }: { staffId: string; status: string; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function update() {
    setBusy(true); setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const { response } = await authenticatedFetch(`/v1/mobile/staff/${staffId}/status`, session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: next }) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "Staff access could not be updated.");
      onChanged();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Staff access could not be updated."); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 6, marginTop: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void update()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy ? "Updating…" : status === "ACTIVE" ? "Deactivate staff" : "Reactivate staff"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>;
}

function StudentLifecycleActions({ student, onChanged }: { student: MobileRow; onChanged: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [givenName, setGivenName] = useState(student.fullName?.split(" ")[0] ?? "");
  const [familyName, setFamilyName] = useState(student.fullName?.split(" ").slice(1).join(" ") ?? "");
  const [previousSchool, setPreviousSchool] = useState(student.customFields?.previousSchool ?? "");
  const [birthDate, setBirthDate] = useState(student.customFields?.birthDate ?? "");
  const [needsTransport, setNeedsTransport] = useState(student.customFields?.needsTransport ?? false);
  const [options, setOptions] = useState<StudentCreateOptions>({ classes: [], academicYears: [] });
  const [classId, setClassId] = useState(student.classId ?? "");
  const [academicYearId, setAcademicYearId] = useState(student.academicYearId ?? "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { void readSession().then(async (session) => { if (!session) return; const { response } = await authenticatedFetch("/v1/results/options", session); if (response.ok) { const result = await response.json() as { data: StudentCreateOptions }; setOptions(result.data); } }).catch(() => undefined); }, []);
  async function updateProfile() {
    setBusy("profile"); setError("");
    try { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch(`/v1/mobile/students/${student.id}`, session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ givenName, familyName, customFields: { ...(previousSchool.trim() ? { previousSchool: previousSchool.trim() } : {}), ...(birthDate ? { birthDate } : {}), needsTransport } }) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message ?? "Student profile could not be updated."); onChanged(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Student profile could not be updated."); } finally { setBusy(""); }
  }
  async function transfer() {
    const sectionId = options.classes.find((item) => item.id === classId)?.sectionId;
    if (!student.enrollmentId || !sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId) { setError("Choose a class and year in the same reviewed section."); return; }
    setBusy("transfer"); setError("");
    try { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch(`/v1/mobile/students/${student.id}/transfer`, session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enrollmentId: student.enrollmentId, sectionId, classId, academicYearId }) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message ?? "Student enrollment could not be transferred."); onChanged(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Student enrollment could not be transferred."); } finally { setBusy(""); }
  }
  async function lifecycle(action: "ARCHIVE" | "GRADUATE" | "REPEAT") {
    const sectionId = options.classes.find((item) => item.id === classId)?.sectionId;
    if (!student.enrollmentId || (action === "REPEAT" && (!sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId))) { setError("Choose an active enrollment and a class and year in the same section to repeat."); return; }
    setBusy(action); setError("");
    try {
      const session = await readSession(); if (!session) throw new Error("Sign in again to continue.");
      const body = action === "REPEAT" ? { action, enrollmentId: student.enrollmentId, sectionId, classId, academicYearId } : { action, enrollmentId: student.enrollmentId };
      const { response } = await authenticatedFetch(`/v1/mobile/students/${student.id}/lifecycle`, session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "Student lifecycle action could not be completed.");
      onChanged();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Student lifecycle action could not be completed."); }
    finally { setBusy(""); }
  }
  return <View style={{ gap: 7, marginTop: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close student actions" : "Edit or transfer"}</Text></Pressable>{expanded && <View style={{ gap: 8 }}><TextInput value={givenName} onChangeText={setGivenName} placeholder="Given name" accessibilityLabel="Student given name" style={styles.searchInput} /><TextInput value={familyName} onChangeText={setFamilyName} placeholder="Family name" accessibilityLabel="Student family name" style={styles.searchInput} /><TextInput value={previousSchool} onChangeText={setPreviousSchool} placeholder="Previous school" accessibilityLabel="Previous school" style={styles.searchInput} /><TextInput value={birthDate} onChangeText={setBirthDate} placeholder="Birth date YYYY-MM-DD" accessibilityLabel="Birth date" style={styles.searchInput} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: needsTransport }} onPress={() => setNeedsTransport((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{needsTransport ? "✓ Transport needed" : "Transport needed? No"}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy }} disabled={!!busy} onPress={() => void updateProfile()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy === "profile" ? "Saving…" : "Save profile"}</Text></Pressable><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}><Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void lifecycle("REPEAT")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy === "REPEAT" ? "Repeating…" : "Repeat enrollment"}</Text></Pressable><Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void lifecycle("GRADUATE")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy === "GRADUATE" ? "Graduating…" : "Graduate"}</Text></Pressable><Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void lifecycle("ARCHIVE")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy === "ARCHIVE" ? "Archiving…" : "Archive student"}</Text></Pressable></View><Text style={styles.familyPickerLabel}>Transfer class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Academic year</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.academicYears.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: academicYearId === item.id }} onPress={() => setAcademicYearId(item.id)} style={[styles.childChip, academicYearId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, academicYearId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy }} disabled={!!busy} onPress={() => void transfer()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy === "transfer" ? "Transferring…" : "Transfer enrollment"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>}</View>;
}

function ResultRunCreator({ onCreated }: { onCreated: () => void }) {
  const [options, setOptions] = useState<ResultOptions>({ sections: [], classes: [], academicYears: [], periods: [] });
  const [classId, setClassId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void readSession().then(async (session) => {
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/results/options", session);
      const result = await response.json() as { data?: ResultOptions; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load result setup.");
      if (!cancelled) { setOptions(result.data); setClassId(result.data.classes[0]?.id ?? ""); setPeriodId(result.data.periods[0]?.id ?? ""); }
    }).catch((caught: unknown) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load result setup."); });
    return () => { cancelled = true; };
  }, []);
  async function create() {
    if (!classId || !periodId) { setError("Choose a class and period."); return; }
    setBusy(true); setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/results/runs", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ classId, periodId }) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "Could not open the result run.");
      onCreated();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not open the result run."); }
    finally { setBusy(false); }
  }
  return <View style={styles.profileCard}><Text style={styles.recordTitle}>Start a result run</Text><Text style={styles.recordMeta}>Choose a class and period that already have configured assessments.</Text><Text style={styles.familyPickerLabel}>Class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Period</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.periods.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: periodId === item.id }} onPress={() => setPeriodId(item.id)} style={[styles.childChip, periodId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, periodId === item.id && styles.childChipTextActive]}>{item.academicYear.name} · {item.name}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !classId || !periodId, busy }} disabled={busy || !classId || !periodId} onPress={() => void create()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy ? "Opening…" : "Open result run"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>;
}

function ResultRunActions({ runId, status, role, onRefresh }: { runId: string; status: string; role: string; onRefresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const actions: { label: string; action: string }[] = [];
  if (["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(role) && ["DRAFT", "RETURNED", "REOPENED"].includes(status)) actions.push({ label: "Submit for review", action: "submit" });
  if (role === "EXAM_OFFICER" && status === "SUBMITTED") actions.push({ label: "Recommend approval", action: "review" });
  if (role === "EXAM_OFFICER" && ["SUBMITTED", "REVIEWED"].includes(status)) actions.push({ label: "Return for correction", action: "return" });
  if (["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && ["SUBMITTED", "REVIEWED"].includes(status)) actions.push({ label: "Approve result", action: "approve" });
  if (["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && status === "APPROVED") actions.push({ label: "Publish result", action: "publish" });
  const canReopen = ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && ["APPROVED", "PUBLISHED"].includes(status);
  async function perform(action: string) {
    if (["reopen", "return"].includes(action) && reason.trim().length < 5) { setError("Enter a reason with at least five characters."); return; }
    setBusy(true); setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch(`/v1/results/${runId}/${action}`, session, { method: "POST", headers: { "content-type": "application/json" }, ...(["reopen", "return"].includes(action) ? { body: JSON.stringify({ reason: reason.trim() }) } : {}) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "The result action could not be completed.");
      setReason(""); onRefresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The result action could not be completed."); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 8, marginTop: 10 }}>
    {actions.map((item) => <Pressable key={item.action} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void perform(item.action)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy ? "Working…" : item.label}</Text></Pressable>)}
    {(canReopen || (role === "EXAM_OFFICER" && ["SUBMITTED", "REVIEWED"].includes(status))) && <><TextInput value={reason} onChangeText={setReason} placeholder={canReopen ? "Reason for reopening" : "Reason for return"} accessibilityLabel={canReopen ? "Reason for reopening result" : "Reason for returning result"} style={styles.searchInput} />{canReopen && <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void perform("reopen")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Reopen result</Text></Pressable>}</>}
    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
  </View>;
}

function AssessmentEntry({ assessmentId, tenantId, actorId, onBack }: { assessmentId: string; tenantId: string; actorId: string; onBack: () => void }) {
  const { width: viewportWidth } = useWindowDimensions();
  const compact = viewportWidth < 380;
  const [roster, setRoster] = useState<AssessmentRoster | null>(null);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [competencyDrafts, setCompetencyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, RosterStudent["status"]>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<MarkDraft[]>([]);
  useEffect(() => { if (tenantId && actorId) void pendingMarkDrafts(tenantId, actorId).then(setDrafts).catch(() => undefined); }, [tenantId, actorId]);
  useEffect(() => {
    let cancelled = false;
    setRoster(null);
    setError("");
    void readSession().then(async (session) => {
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch(`/v1/mobile/assessments/${assessmentId}/roster`, session);
      if (!response.ok) throw new Error("The assigned roster could not be loaded.");
      const result = await response.json() as { data: AssessmentRoster };
      if (!cancelled) {
        setRoster(result.data);
        setScoreDrafts(Object.fromEntries(result.data.students.map((student) => [student.enrollmentId, student.score === null ? "" : String(student.score)])));
        setCompetencyDrafts(Object.fromEntries(result.data.students.map((student) => [student.enrollmentId, student.competencyCode ?? ""])));
        setStatusDrafts(Object.fromEntries(result.data.students.map((student) => [student.enrollmentId, student.status])));
      }
    }).catch((caught: unknown) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "The assigned roster could not be loaded."); });
    return () => { cancelled = true; };
  }, [assessmentId]);

  async function save(student: RosterStudent) {
    const competencyCode = competencyDrafts[student.enrollmentId] || null;
    const rawScore = scoreDrafts[student.enrollmentId]?.trim() ?? "";
    const score = competencyCode ? null : rawScore ? Number(rawScore) : null;
    if (roster?.assessment.assessmentMode === "COMPETENCY" && !competencyCode) { setError("Choose a competency level before saving."); return; }
    if (rawScore && (!Number.isFinite(score) || score! < 0 || score! > (roster?.assessment.maxMark ?? 20))) {
      setError(`Enter a score from 0 to ${roster?.assessment.maxMark ?? 20}.`);
      return;
    }
    setSaving(student.enrollmentId);
    setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const nextStatus = score !== null || competencyCode ? "SCORED" : statusDrafts[student.enrollmentId] ?? "MISSING";
      let response: Response;
      try {
        ({ response } = await authenticatedFetch("/v1/mobile/marks", session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ assessmentId, enrollmentId: student.enrollmentId, score: nextStatus === "SCORED" ? score : null, competencyCode: nextStatus === "SCORED" ? competencyCode : null, status: nextStatus, expectedVersion: student.version }) }));
      } catch {
        if (!tenantId || !actorId) throw new Error("Offline drafts are unavailable until the school session is refreshed.");
        const draft = await enqueueMarkDraft(tenantId, actorId, { assessmentId, enrollmentId: student.enrollmentId, score: nextStatus === "SCORED" && !competencyCode ? score : null, competencyCode: nextStatus === "SCORED" ? competencyCode : null, status: nextStatus, expectedVersion: student.version });
        setDrafts((current) => [...current, draft]);
        setRoster((current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === student.enrollmentId ? { ...item, score: draft.value.score, competencyCode: draft.value.competencyCode ?? null, status: draft.value.status } : item) } : current);
        setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: draft.value.status }));
        return;
      }
      const result = await response.json().catch(() => null) as { data?: { score: number | null; competencyCode: string | null; status: RosterStudent["status"]; version: number }; message?: string } | null;
      if (!response.ok || !result?.data) throw new Error(result?.message ?? "The mark was not saved. Refresh and review the mark before retrying.");
      setRoster((current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === student.enrollmentId ? { ...item, score: result.data!.score, competencyCode: result.data!.competencyCode, status: result.data!.status, version: result.data!.version } : item) } : current);
      setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: result.data!.status }));
      Alert.alert("Mark saved", "The school record was updated.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The mark was not saved."); }
    finally { setSaving(null); }
  }

  async function syncDrafts() {
    const session = await readSession();
    if (!session) { setError("Sign in again to sync saved marks."); return; }
    setSaving("sync"); setError("");
    try {
      const queued = (await pendingMarkDrafts(tenantId, actorId)).filter((draft) => draft.state === "queued" && draft.value.assessmentId === assessmentId).slice(0, 50);
      if (queued.length) {
        setDrafts((current) => current.map((draft) => queued.some((item) => item.id === draft.id) ? { ...draft, state: "syncing" } : draft));
        const { response } = await authenticatedFetch("/v1/mobile/marks/sync", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ protocolVersion: 1, operations: queued.map((draft) => ({ id: draft.id, value: draft.value })) }) });
        const result = await response.json().catch(() => null) as { data?: { results: { id: string; state: "applied" | "conflict" | "rejected"; message?: string }[] }; message?: string } | null;
        if (!response.ok || !result?.data) throw new Error(result?.message ?? "Saved marks could not be synchronized.");
        const outcomes = new Map(result.data.results.map((item) => [item.id, item]));
        for (const draft of queued) {
          const outcome = outcomes.get(draft.id);
          if (outcome?.state === "applied") await removeMarkDraft(draft.id);
          else if (outcome?.state === "conflict") await recordMarkDraftAttempt(draft.id, "conflict", outcome.message ?? "The server mark version changed. Refresh and review this mark.");
          else if (outcome?.state === "rejected") await recordMarkDraftAttempt(draft.id, "rejected", outcome?.message ?? "The server rejected this mark. Check access and assessment rules.");
          else await recordMarkDraftAttempt(draft.id, "queued", "The server did not return a result for this draft. It is safe to retry.");
        }
      }
      setDrafts(await pendingMarkDrafts(tenantId, actorId));
      const { response } = await authenticatedFetch(`/v1/mobile/assessments/${assessmentId}/roster`, session);
      if (response.ok) { const result = await response.json() as { data: AssessmentRoster }; setRoster(result.data); setScoreDrafts(Object.fromEntries(result.data.students.map((item) => [item.enrollmentId, item.score === null ? "" : String(item.score)]))); setCompetencyDrafts(Object.fromEntries(result.data.students.map((item) => [item.enrollmentId, item.competencyCode ?? ""]))); setStatusDrafts(Object.fromEntries(result.data.students.map((item) => [item.enrollmentId, item.status]))); }
    } catch (caught) {
      const queued = (await pendingMarkDrafts(tenantId, actorId)).filter((draft) => draft.state === "queued" && draft.value.assessmentId === assessmentId);
      await Promise.all(queued.map((draft) => recordMarkDraftAttempt(draft.id, "queued", caught instanceof Error ? caught.message : "Network unavailable. Draft remains queued for retry.")));
      setDrafts(await pendingMarkDrafts(tenantId, actorId));
      setError(caught instanceof Error ? caught.message : "Saved marks could not be synchronized. Drafts remain queued.");
    } finally { setSaving(null); }
  }

  if (!roster) return <View style={styles.rosterState}>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : <ActivityIndicator color={colors.forest} accessibilityLabel="Loading assessment roster" />}<Pressable accessibilityRole="button" onPress={onBack} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Back to assessments</Text></Pressable></View>;
  return <View style={styles.rosterWrap}>
    <Pressable accessibilityRole="button" onPress={onBack} style={styles.backToAssignments}><Text style={styles.backToAssignmentsText}>‹ Back to assessments</Text></Pressable>
    <View style={styles.rosterHeading}><Text style={styles.recordTitle}>{roster.assessment.className} · {roster.assessment.subjectName}</Text><Text style={styles.recordMeta}>{roster.assessment.periodName} · {roster.assessment.academicYear} · {roster.assessment.assessmentMode} mode{roster.assessment.policyVersion ? ` · policy v${roster.assessment.policyVersion}` : " · default policy"} · out of {roster.assessment.maxMark}</Text></View>
    <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Completion {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) !== "MISSING").length}/{roster.students.length} · Missing {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "MISSING").length} · Absent {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "ABSENT").length} · Exempt {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "EXEMPT").length}</Text></View>
    {roster.assessment.assessmentMode !== "NUMERIC" && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{roster.assessment.assessmentMode === "MIXED" ? "Choose a numeric mark or competency level for each learner." : "Choose a configured competency level for each learner."}</Text></View>}
    {roster.locked && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>This result run is locked. Marks are read-only until an authorized school leader reopens it.</Text></View>}
    {drafts.filter((item) => item.value.assessmentId === assessmentId).length > 0 && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{drafts.filter((item) => item.value.assessmentId === assessmentId).length} local/server draft(s) · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "queued").length} queued · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "syncing").length} syncing · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "conflict").length} conflict(s) · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "rejected").length} rejected</Text>{drafts.filter((item) => item.value.assessmentId === assessmentId && item.lastError).slice(0, 2).map((item) => <Text key={item.id} style={styles.readOnlyText}>{item.value.enrollmentId.slice(0, 8)}: {item.lastError} · attempts {item.attempts}</Text>)}<Pressable accessibilityRole="button" accessibilityState={{ disabled: saving === "sync", busy: saving === "sync" }} disabled={saving === "sync"} onPress={() => void syncDrafts()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{saving === "sync" ? "Syncing…" : "Sync saved marks"}</Text></Pressable><Pressable accessibilityRole="button" disabled={saving === "sync"} onPress={() => { const unresolved = drafts.filter((item) => item.value.assessmentId === assessmentId && item.state !== "queued"); void Promise.all(unresolved.map((item) => removeMarkDraft(item.id))).then(() => pendingMarkDrafts(tenantId, actorId)).then(setDrafts); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Dismiss conflicts and rejected drafts</Text></Pressable></View>}
    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    {roster.students.map((student) => <View key={student.enrollmentId} style={[styles.markRow, compact && styles.markRowCompact]}>
      <View style={[styles.markIdentity, compact && styles.markIdentityCompact]}><Text style={styles.recordTitle}>{student.fullName}</Text><Text style={styles.recordMeta}>{student.matricule} · {student.status.toLowerCase()}</Text></View>
      {roster.assessment.assessmentMode !== "COMPETENCY" && <TextInput value={scoreDrafts[student.enrollmentId] ?? ""} onChangeText={(value) => { setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: value })); if (value) setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} editable={!roster.locked && saving !== student.enrollmentId} keyboardType="decimal-pad" accessibilityLabel={`${student.fullName} mark out of ${roster.assessment.maxMark}`} placeholder="Numeric mark" style={styles.markInput} />}
      {roster.assessment.assessmentMode !== "NUMERIC" && (roster.assessment.gradingPolicy?.competencyLevels ?? []).map((level) => <Pressable key={level.code} accessibilityRole="button" accessibilityState={{ selected: competencyDrafts[student.enrollmentId] === level.code, disabled: roster.locked || saving === student.enrollmentId }} disabled={roster.locked || saving === student.enrollmentId} onPress={() => { setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === level.code ? "" : level.code })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{level.code} · {level.label}</Text></Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel={statusDrafts[student.enrollmentId] === "ABSENT" ? `Remove absent status for ${student.fullName}` : `Mark ${student.fullName} absent`} accessibilityState={{ selected: statusDrafts[student.enrollmentId] === "ABSENT", disabled: roster.locked }} disabled={roster.locked} onPress={() => { setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === "ABSENT" ? "MISSING" : "ABSENT" })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={[styles.absentButton, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentButtonSelected]}><Text style={[styles.absentText, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentTextSelected]}>Absent</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={statusDrafts[student.enrollmentId] === "EXEMPT" ? `Remove exempt status for ${student.fullName}` : `Mark ${student.fullName} exempt`} accessibilityState={{ selected: statusDrafts[student.enrollmentId] === "EXEMPT", disabled: roster.locked }} disabled={roster.locked} onPress={() => { setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === "EXEMPT" ? "MISSING" : "EXEMPT" })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={[styles.absentButton, statusDrafts[student.enrollmentId] === "EXEMPT" && styles.absentButtonSelected]}><Text style={[styles.absentText, statusDrafts[student.enrollmentId] === "EXEMPT" && styles.absentTextSelected]}>Exempt</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Save mark for ${student.fullName}`} accessibilityState={{ disabled: roster.locked || saving === student.enrollmentId, busy: saving === student.enrollmentId }} disabled={roster.locked || (roster.assessment.assessmentMode === "COMPETENCY" && !competencyDrafts[student.enrollmentId]) || saving === student.enrollmentId} onPress={() => void save(student)} style={[styles.markSaveButton, roster.locked && styles.markSaveDisabled]}>{saving === student.enrollmentId ? <ActivityIndicator color="white" accessibilityLabel="Saving mark" /> : <Text style={styles.markSaveText}>Save</Text>}</Pressable>
    </View>)}
    {roster.students.length === 0 && <Text style={styles.emptyBody}>No active students are enrolled in this class for the selected academic year.</Text>}
  </View>;
}

function recordTitle(record: MobileRow, tab: string, peopleView: "students" | "staff") {
  if (tab === "people" && peopleView === "staff") return record.fullName ?? "Staff member";
  if (tab === "students" || tab === "people") return record.fullName ?? "Student";
  if (tab === "classes") return record.name ?? "Class";
  if (tab === "marks" || tab === "academic-work") return `${record.className ?? "Class"} · ${record.subjectName ?? "Subject"}`;
  if (tab === "results" && record.studentName) return `${record.studentName} · ${record.schoolClass?.name ?? "Class"}`;
  return `${record.schoolClass?.name ?? "Class"} · ${record.period?.name ?? "Result"}`;
}
function recordDescription(record: MobileRow, tab: string, peopleView: "students" | "staff", language: string) {
  if (tab === "people" && peopleView === "staff") return [record.role?.toLowerCase().replaceAll("_", " "), record.email].filter(Boolean).join(" · ");
  if (tab === "students" || tab === "people") return [record.matricule, record.class, record.academicYear].filter(Boolean).join(" · ");
  if (tab === "classes") return [record.level, record.classTeacher ? `Class teacher: ${record.classTeacher}` : "Class teacher not designated", `${record.learnerCount ?? 0} learners`, record.subjects?.join(", ")].filter(Boolean).join(" · ");
  if (tab === "marks" || tab === "academic-work") return record.assessments?.length ? record.assessments.map((item) => `${item.name} · ${item.periodName}`).join("  /  ") : "No assessments have been configured for this offering.";
  if (tab === "results" && record.studentName) return [record.period?.name, record.period?.academicYear?.name, record.publishedAt ? `Published ${new Date(record.publishedAt).toLocaleDateString(language.startsWith("fr") ? "fr-FR" : "en-GB")}` : record.status?.toLowerCase(), record.summary ? `${record.summary.overallPercent === null ? "—" : `${record.summary.overallPercent.toFixed(1)}%`} · ${record.summary.overallGrade ?? "no grade"} · ${record.summary.promotionEligible ? "promotion eligible" : "promotion not eligible"}${record.summary.honourRoll ? " · honour roll" : ""}${record.summary.comments?.[language.startsWith("fr") ? "fr" : "en"] ? ` · ${record.summary.comments[language.startsWith("fr") ? "fr" : "en"]}` : ""}` : "", ...(record.marks ?? []).map((mark) => `${mark.subject}: ${mark.competencyCode ?? (mark.score === null ? mark.status.toLowerCase() : mark.score)}`)].filter(Boolean).join(" · ");
  return [record.period?.academicYear?.name, record.status?.toLowerCase().replaceAll("_", " ")].filter(Boolean).join(" · ");
}

function emptyTitle(tab: string) {
  const labels: Record<string, string> = {
    classes: "No class assignments loaded", marks: "Select an assigned assessment", results: "No result records loaded", people: "No people records loaded",
    academics: "No academic setup loaded", "academic-work": "No assessments loaded", students: "No student records loaded", documents: "No documents available",
    fees: "No fee records loaded", reports: "No report cards available", profile: "Account details", account: "Account settings",
  };
  return labels[tab] ?? "Nothing to show yet";
}
function emptyDescription(tab: string, role: string) {
  if (tab === "marks") return "Marks entry opens after your school assigns classes, subjects and an assessment to your account.";
  if (tab === "results" && role === "PARENT") return "The school has not made an approved result or report card available to this account.";
  if (tab === "documents" || tab === "reports") return "When your school publishes an authorized report, it will appear here with a preview and page controls.";
  if (tab === "fees") return "A bursar can search active learner fee accounts and record external payments after fee records are available.";
  if (tab === "people" || tab === "students") return "Use the search field when records are available. Results stay limited to your school and your role.";
  if (tab === "academics" || tab === "academic-work" || tab === "classes") return "Ask your school administrator to assign or configure the academic records for this school year.";
  return "This account is active. Your school records will appear here when they are available to your role.";
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: colors.canvas }, loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.canvas },
  frame: { flex: 1, width: "100%", maxWidth: 620, alignSelf: "center", backgroundColor: colors.canvas }, frameTablet: { maxWidth: 1080, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line },
  topbar: { minHeight: 66, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.surface }, topbarTablet: { paddingHorizontal: space.xl },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 10 }, brand: { fontFamily: fontFamily.display, color: colors.forest, fontWeight: "700", fontSize: 16 }, brandCaption: { fontFamily: fontFamily.regular, marginTop: 2, color: colors.muted, fontSize: 12, textTransform: "capitalize" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 }, settingsButton: { minHeight: 48, paddingLeft: 8, flexDirection: "row", alignItems: "center", gap: 7 }, settingsLabel: { fontFamily: fontFamily.semibold, color: colors.forest, fontSize: 12 }, language: { minWidth: 48, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }, languageText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, avatar: { width: 42, height: 42, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#e8f2ea" }, avatarText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13 },
  scroll: { flexGrow: 1, padding: space.md, paddingBottom: 20 }, scrollTablet: { paddingHorizontal: space.xl, paddingTop: space.xl }, content: { width: "100%", maxWidth: 560, alignSelf: "center" }, contentTablet: { maxWidth: 920 }, pageHeadingRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space.md, marginTop: space.lg }, pageHeadingText: { flex: 1 }, eyebrow: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.7 }, heading: { fontFamily: fontFamily.display, marginTop: 5, color: colors.ink, fontWeight: "700", fontSize: type.pageTitle, letterSpacing: -0.45 }, headingTablet: { fontSize: 34 }, sub: { fontFamily: fontFamily.regular, marginTop: 7, color: colors.muted, fontSize: 14, lineHeight: 21 }, roleChip: { minHeight: 36, maxWidth: 150, paddingHorizontal: 12, justifyContent: "center", borderRadius: radius.pill, backgroundColor: "#e9f5ee" }, roleChipText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11, textTransform: "capitalize" },
  connectionCard: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: space.lg, padding: 13, borderWidth: 1, borderColor: "#d7e8dc", borderRadius: radius.md, backgroundColor: "#edf5ef" }, connectionDot: { width: 9, height: 9, borderRadius: 5 }, dotOnline: { backgroundColor: colors.success }, connectionCopy: { flex: 1 }, connectionTitle: { fontFamily: fontFamily.bold, color: colors.forestDeep, fontSize: 13 }, connectionBody: { fontFamily: fontFamily.regular, marginTop: 3, color: colors.muted, fontSize: 12, lineHeight: 18 }, chevron: { fontFamily: fontFamily.regular, color: colors.forest, fontSize: 26, paddingHorizontal: 4 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: space.lg }, statCard: { flex: 1, minWidth: 145, minHeight: 112, padding: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, statLabel: { fontFamily: fontFamily.semibold, color: colors.muted, fontSize: 12 }, statValue: { fontFamily: fontFamily.display, marginTop: 9, color: colors.ink, fontSize: 25, fontWeight: "700" }, statValueText: { fontSize: 17 }, statNote: { fontFamily: fontFamily.regular, marginTop: 3, color: colors.muted, fontSize: 11, lineHeight: 15 },
  sectionHeading: { marginTop: space.xl, marginBottom: 9 }, sectionTitle: { fontFamily: fontFamily.display, color: colors.ink, fontSize: type.section, fontWeight: "700" }, sectionHint: { fontFamily: fontFamily.regular, marginTop: 3, color: colors.muted, fontSize: 12 }, taskList: { overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, taskRow: { minHeight: 76, paddingHorizontal: 12, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 11, borderBottomWidth: 1, borderBottomColor: colors.line }, taskIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#edf5ef" }, taskIconText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 18 }, taskCopy: { flex: 1 }, taskTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 14 }, taskDescription: { fontFamily: fontFamily.regular, marginTop: 3, color: colors.muted, fontSize: 12, lineHeight: 17 }, pressed: { backgroundColor: "#f2f7f3" },
  searchBox: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 8, marginTop: space.lg, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, searchGlyph: { fontSize: 21, color: colors.muted }, searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontFamily: fontFamily.regular }, recordsList: { marginTop: space.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, recordRow: { minHeight: 70, paddingHorizontal: 13, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, recordCopy: { flex: 1 }, recordTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 14 }, recordMeta: { fontFamily: fontFamily.regular, marginTop: 4, color: colors.muted, fontSize: 12, lineHeight: 18 }, listSpinner: { margin: 20 }, loadingList: { gap: 8, marginTop: 12 }, loadingRecord: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 13, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, loadingAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#e4ece5" }, loadingCopy: { flex: 1, gap: 8 }, loadingLinePrimary: { width: "58%", height: 11, borderRadius: 6, backgroundColor: "#e4ece5" }, loadingLineSecondary: { width: "82%", height: 9, borderRadius: 5, backgroundColor: "#edf1ed" }, listState: { alignItems: "center", paddingHorizontal: 18, paddingVertical: 22 }, loadMoreButton: { minHeight: 48, margin: 10, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: "#edf5ef" }, moduleEmpty: { alignItems: "center", marginTop: space.lg, paddingHorizontal: space.lg, paddingVertical: space.xl, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, emptyIcon: { width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: "#edf5ef" }, emptyIconText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 17 }, emptyTitle: { fontFamily: fontFamily.display, marginTop: 13, color: colors.ink, fontSize: 18, textAlign: "center", fontWeight: "700" }, emptyBody: { fontFamily: fontFamily.regular, maxWidth: 460, marginTop: 7, color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center" }, secondaryButton: { minHeight: 48, justifyContent: "center", marginTop: 17, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md }, secondaryButtonText: { fontFamily: fontFamily.bold, color: colors.forest }, readOnlyBox: { width: "100%", marginTop: 14, padding: 12, borderRadius: radius.sm, backgroundColor: "#f1f5f1" }, readOnlyText: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 12, lineHeight: 18 }, updateRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, profileCard: { marginTop: 12, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, infoEyebrow: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11, letterSpacing: 0.6 }, profileName: { fontFamily: fontFamily.display, marginTop: 12, color: colors.ink, fontSize: 20, fontWeight: "700" }, profileDetail: { fontFamily: fontFamily.regular, marginTop: 8, color: colors.muted, fontSize: 14 }, related: { marginTop: space.xl }, relatedRow: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.line }, relatedLabel: { fontFamily: fontFamily.semibold, color: colors.ink, fontSize: 14 },
  tabBar: { minHeight: 66, paddingHorizontal: 3, paddingTop: 5, paddingBottom: 4, flexDirection: "row", justifyContent: "space-around", borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }, tabBarTablet: { width: "100%", maxWidth: 1080, alignSelf: "center", paddingHorizontal: space.xl }, tab: { flex: 1, minWidth: 0, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 12 }, tabActive: { backgroundColor: "#edf5ef" }, tabIcon: { fontFamily: fontFamily.bold, minHeight: 23, color: colors.muted, fontSize: 19, textAlign: "center" }, tabIconActive: { color: colors.forest }, tabLabel: { fontFamily: fontFamily.medium, maxWidth: "100%", color: colors.muted, fontSize: 10 }, tabLabelActive: { fontFamily: fontFamily.bold, color: colors.forest },
  peopleSwitch: { flexDirection: "row", gap: 6, marginTop: space.lg, padding: 4, borderRadius: radius.md, backgroundColor: "#e9eee9" }, peopleSwitchButton: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", borderRadius: radius.sm }, peopleSwitchButtonActive: { backgroundColor: colors.surface }, peopleSwitchText: { fontFamily: fontFamily.semibold, color: colors.muted, fontSize: 13 }, peopleSwitchTextActive: { fontFamily: fontFamily.bold, color: colors.forest },
  offeringCard: { padding: 13, borderBottomWidth: 1, borderBottomColor: colors.line }, assessmentRow: { minHeight: 56, marginTop: 8, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", borderRadius: radius.sm, backgroundColor: "#f5f8f5" }, assessmentTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 13 }, rosterWrap: { marginTop: 10 }, rosterState: { alignItems: "center", padding: 18 }, backToAssignments: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" }, backToAssignmentsText: { fontFamily: fontFamily.bold, color: colors.forest }, rosterHeading: { padding: 13, borderRadius: radius.md, backgroundColor: "#edf5ef" }, markRow: { minHeight: 74, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }, markIdentity: { flex: 1, minWidth: 70 }, markRowCompact: { flexWrap: "wrap", rowGap: 7 }, markIdentityCompact: { flexBasis: "100%" }, markInput: { width: 62, minHeight: 48, paddingHorizontal: 8, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, color: colors.ink, textAlign: "center", fontFamily: fontFamily.semibold }, absentButton: { minWidth: 58, minHeight: 48, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface }, absentButtonSelected: { borderColor: colors.warning, backgroundColor: "#fff3d8" }, absentText: { fontFamily: fontFamily.semibold, color: colors.muted, fontSize: 10 }, absentTextSelected: { color: colors.warning }, markSaveButton: { minWidth: 60, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.forest }, markSaveDisabled: { opacity: 0.5 }, markSaveText: { fontFamily: fontFamily.bold, color: colors.surface }, errorText: { fontFamily: fontFamily.medium, marginTop: 10, padding: 10, borderRadius: radius.sm, color: colors.danger, backgroundColor: "#fff0ef" },
  warning: { marginTop: 14, padding: 13, borderRadius: radius.md, backgroundColor: "#fff3d8" }, warningTitle: { fontFamily: fontFamily.bold, color: "#70430b" }, cardBody: { fontFamily: fontFamily.regular, marginTop: 6, color: colors.muted, lineHeight: 19 }, dangerButton: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center", marginTop: 14, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: "#fff0ef" }, dangerButtonText: { fontFamily: fontFamily.bold, color: colors.danger }, errorPane: { width: "100%", maxWidth: 560, alignSelf: "center", padding: space.lg }, button: { minHeight: 50, alignSelf: "flex-start", minWidth: 148, marginTop: space.xl, paddingHorizontal: 18, borderRadius: radius.md, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }, buttonText: { fontFamily: fontFamily.extraBold, color: "white", fontWeight: "800" },
  familyHome: { gap: 12 }, familyWelcome: { padding: 17, borderRadius: radius.md, backgroundColor: "#eaf4ed" }, familyEyebrow: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11, letterSpacing: 0.8 }, familyTitle: { fontFamily: fontFamily.display, marginTop: 7, color: colors.ink, fontSize: 21, fontWeight: "700" }, familyCopy: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.muted, fontSize: 13, lineHeight: 19 }, familySectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }, familyCount: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 }, childCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, childAvatar: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 21, backgroundColor: "#eaf4ed" }, childAvatarText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, childCopy: { flex: 1, minWidth: 0 }, childName: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 14 }, childMeta: { fontFamily: fontFamily.medium, marginTop: 3, color: colors.muted, fontSize: 11 }, childStatus: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.muted, fontSize: 11, lineHeight: 16 }, childAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: "#edf5ef" }, childActionText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, familySchool: { marginTop: 4, padding: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }, familySchoolLabel: { fontFamily: fontFamily.bold, color: colors.muted, fontSize: 11 }, familySchoolName: { fontFamily: fontFamily.display, marginTop: 5, color: colors.ink, fontSize: 16, fontWeight: "700", textTransform: "capitalize" }, familyChildPicker: { marginTop: space.md }, familyPickerLabel: { fontFamily: fontFamily.medium, marginBottom: 6, color: colors.muted, fontSize: 12 }, childChips: { gap: 7, paddingRight: 10 }, childChip: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, childChipActive: { borderColor: colors.forest, backgroundColor: "#eaf4ed" }, childChipText: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 }, childChipTextActive: { fontFamily: fontFamily.bold, color: colors.forest }, profileLayout: { gap: 12 }, profileHero: { minHeight: 116, flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }, profileHeroAvatar: { width: 64, height: 64, alignItems: "center", justifyContent: "center", borderRadius: 32, backgroundColor: colors.forest }, profileHeroInitials: { fontFamily: fontFamily.bold, color: colors.surface, fontSize: 18 }, profileHeroCopy: { flex: 1, minWidth: 0 }, rolePill: { alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: "#eaf4ed" }, rolePillText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11 }, profileDetailRow: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, profileDetailLabel: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 13 }, profileDetailValue: { fontFamily: fontFamily.semibold, flexShrink: 1, color: colors.ink, fontSize: 13, textAlign: "right", textTransform: "capitalize" }, profileSectionTitle: { fontFamily: fontFamily.display, marginTop: 8, color: colors.ink, fontSize: 17, fontWeight: "700" },
  modalScrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(12, 24, 18, 0.42)" }, sheet: { maxHeight: "85%", paddingHorizontal: space.md, paddingTop: 9, paddingBottom: space.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface }, sheetTablet: { width: "100%", maxWidth: 680, alignSelf: "center", borderRadius: 24 }, sheetHandle: { width: 38, height: 4, alignSelf: "center", borderRadius: 3, backgroundColor: colors.line }, sheetTitle: { fontFamily: fontFamily.display, marginTop: space.md, color: colors.ink, fontSize: 22, fontWeight: "700" }, sheetRow: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.line }, sheetRowText: { fontFamily: fontFamily.semibold, color: colors.ink }, cancelButton: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 12, borderRadius: radius.md, backgroundColor: "#edf5ef" }, cancelText: { fontFamily: fontFamily.bold, color: colors.forest },
});
