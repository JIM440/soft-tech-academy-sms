import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { colors, radius, space, type } from "@academy/design-tokens";
import { clearSession, readSession } from "../src/storage/session";
import { useSession } from "../src/state/session";
import { authenticatedFetch, signOut as revokeSession } from "../src/api";
import { BrandMark } from "../src/components/brand-mark";
import { fontFamily } from "../src/components/fonts";
import { canUseMobileWorkspace, webWorkspaceMessage } from "../src/mobile-access";

type Member = { id?: string; fullName: string; email: string; role: string; mustResetPassword: boolean };
type OverviewCard = { key: string; label: string; value: number | null; note: string };
type MobileRow = {
  id: string; matricule?: string; fullName?: string; email?: string; role?: string; class?: string | null; academicYear?: string | null;
  name?: string; level?: string; learnerCount?: number; subjects?: string[]; className?: string; subjectName?: string;
  coefficient?: number; maxMark?: number; assessments?: { id: string; name: string; maxMark: number; periodName: string; marksEntered: number }[];
  schoolClass?: { name: string }; period?: { name: string; academicYear: { name: string } };
  status?: string; submittedAt?: string | null; approvedAt?: string | null; publishedAt?: string | null; studentName?: string; marks?: { subject: string; assessment: string; score: number | null; status: string }[];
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
    { key: "marks", label: "Marks", icon: "✎" }, { key: "results", label: "Results", icon: "▥" }, { key: "fees", label: "Fees", icon: "XAF" },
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
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "web-only">("loading");
  const [selected, setSelected] = useState("home");
  const [query, setQuery] = useState("");
  const initials = useMemo(() => member?.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() ?? "ST", [member?.fullName]);

  const load = useCallback(async () => {
    const session = await readSession();
    if (!session) { router.replace("/"); return; }
    const { response, session: activeSession } = await authenticatedFetch("/v1/auth/school/me", session);
    if (!response.ok) { setStatus("error"); return; }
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
      if (overviewResponse.ok) {
        const overviewData = await overviewResponse.json() as { data: { cards: OverviewCard[] } };
        setOverview(overviewData.data.cards);
      }
    }
    setStatus("ready");
  }, [clear, router, setSession]);

  useEffect(() => { void load().catch(() => setStatus("error")); }, [load]);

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
  if (status === "error" || status === "web-only") return (
    <View style={styles.canvas}>
      <View style={styles.errorPane}>
        <BrandMark size={44} />
        <Text style={styles.heading}>{status === "web-only" ? "Use the web workspace" : t("sessionUnavailable")}</Text>
        <Text style={styles.sub}>{status === "web-only" ? webWorkspaceMessage : t("sessionUnavailableHint")}</Text>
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
  const isList = ["students", "people", "classes", "academics", "academic-work", "documents", "reports", "fees", "marks", "results"].includes(tab);
  const listTab = ["students", "people", "classes", "academics", "academic-work", "marks", "results"].includes(tab);
  useEffect(() => {
    if (!listTab) { setRecords([]); setListStatus("idle"); return; }
    let cancelled = false;
    setRecords([]);
    setPage(1);
    setListStatus("loading");
    void loadMobilePage(tab, query, 1, peopleView).then((result) => {
      if (cancelled) return;
      setRecords(result.data);
      setTotalPages(result.pagination.totalPages);
      setListStatus("ready");
    }).catch(() => { if (!cancelled) setListStatus("error"); });
    return () => { cancelled = true; };
  }, [listTab, peopleView, query, tab]);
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
      const result = await loadMobilePage(tab, query, page + 1, peopleView);
      setRecords((current) => [...current, ...result.data]);
      setPage(result.pagination.page);
      setTotalPages(result.pagination.totalPages);
      setListStatus("ready");
    } catch { setListStatus("error"); }
  }
  const readOnlyNote = tab === "marks" ? "Only classes and assessments assigned to you can be edited. Approved results stay locked." : tab === "results" ? "Only result actions granted to your school role are available. Approval and publication require an online connection." : tab === "fees" ? "The school records payments received outside this app. This view does not process payments." : "Records are always scoped to your institution and role.";
  return <>
    {tab === "people" && <View style={styles.peopleSwitch}>{(["students", "staff"] as const).map((view) => <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected: peopleView === view }} onPress={() => { setPeopleView(view); onQuery(""); }} style={[styles.peopleSwitchButton, peopleView === view && styles.peopleSwitchButtonActive]}><Text style={[styles.peopleSwitchText, peopleView === view && styles.peopleSwitchTextActive]}>{view === "students" ? "Students" : "Staff"}</Text></Pressable>)}</View>}
    {isList && ["students", "people"].includes(tab) && <View style={styles.searchBox}><Text style={styles.searchGlyph}>⌕</Text><TextInput value={query} onChangeText={onQuery} placeholder="Search this list" placeholderTextColor={colors.muted} style={styles.searchInput} accessibilityLabel="Search this list" /></View>}
    {listTab && tab === "results" && role === "PARENT" && <View style={styles.familyChildPicker}><Text style={styles.familyPickerLabel}>{t("showingReportsFor")}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: activeChild === "all" }} onPress={() => setActiveChild("all")} style={[styles.childChip, activeChild === "all" && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === "all" && styles.childChipTextActive]}>{t("allChildren")}</Text></Pressable>{linkedChildren.map((child) => <Pressable key={child.id} accessibilityRole="button" accessibilityState={{ selected: activeChild === child.fullName }} onPress={() => setActiveChild(child.fullName)} style={[styles.childChip, activeChild === child.fullName && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === child.fullName && styles.childChipTextActive]}>{child.fullName}</Text></Pressable>)}</ScrollView></View>}
    {listTab && <View style={styles.recordsList}>
      {listStatus === "loading" && records.length === 0 ? <ActivityIndicator style={styles.listSpinner} color={colors.forest} accessibilityLabel="Loading records" /> : null}
      {listStatus === "error" && <View style={styles.listState}><Text style={styles.emptyTitle}>Could not load records</Text><Text style={styles.emptyBody}>Check your connection and try again.</Text><Pressable accessibilityRole="button" onPress={() => { setListStatus("loading"); void loadMobilePage(tab, query, 1, peopleView).then((result) => { setRecords(result.data); setPage(1); setTotalPages(result.pagination.totalPages); setListStatus("ready"); }).catch(() => setListStatus("error")); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View>}
      {listStatus === "ready" && records.length === 0 && <View style={styles.listState}><Text style={styles.emptyTitle}>{tab === "people" && peopleView === "staff" ? "No active staff found" : emptyTitle(tab)}</Text><Text style={styles.emptyBody}>{tab === "people" && peopleView === "staff" ? "Active school staff accounts will appear here." : emptyDescription(tab, role)}</Text></View>}
      {tab === "marks" && selectedAssessmentId ? <AssessmentEntry assessmentId={selectedAssessmentId} onBack={() => setSelectedAssessmentId(null)} /> : records.filter((record) => tab !== "results" || role !== "PARENT" || activeChild === "all" || record.studentName === activeChild).map((record) => tab === "marks" ? <View key={record.id} style={styles.offeringCard}><Text style={styles.recordTitle}>{recordTitle(record, tab, peopleView)}</Text><Text style={styles.recordMeta}>{`Coefficient ${record.coefficient ?? 1} · max ${record.maxMark ?? 20}`}</Text>{record.assessments?.length ? record.assessments.map((assessment) => <Pressable key={assessment.id} accessibilityRole="button" onPress={() => setSelectedAssessmentId(assessment.id)} style={styles.assessmentRow}><View style={styles.recordCopy}><Text style={styles.assessmentTitle}>{assessment.name}</Text><Text style={styles.recordMeta}>{assessment.periodName} · {assessment.marksEntered} marks on file · / {assessment.maxMark}</Text></View><Text style={styles.chevron}>›</Text></Pressable>) : <Text style={styles.emptyBody}>No assessments have been configured for this subject.</Text>}</View> : <View key={record.id} style={styles.recordRow}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{recordTitle(record, tab === "academics" ? "classes" : tab, peopleView)}</Text><Text style={styles.recordMeta}>{recordDescription(record, tab === "academics" ? "classes" : tab, peopleView, language)}</Text></View><Text style={styles.chevron}>›</Text></View>)}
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
    {tab === "settings" && <View style={styles.profileLayout}><View style={styles.profileHero}><View style={styles.profileHeroAvatar}><Text style={styles.profileHeroInitials}>{member.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text></View><View style={styles.profileHeroCopy}><Text style={styles.profileName}>{member.fullName}</Text><Text style={styles.profileDetail}>{member.email}</Text><View style={styles.rolePill}><Text style={styles.rolePillText}>{roleNames[role]}</Text></View></View></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("accountDetails")}</Text><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>{t("familyInstitution")}</Text><Text style={styles.profileDetailValue}>{tenantSlug?.replaceAll("-", " ") ?? "Current institution"}</Text></View><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>Language</Text><Text style={styles.profileDetailValue}>{language === "fr" ? "Français" : "English"}</Text></View><Pressable accessibilityRole="button" onPress={onLanguageChange} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Change language · {language === "fr" ? "EN" : "FR"}</Text></Pressable></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("resultNotifications")}</Text><Text style={styles.profileSectionTitle}>{t("latestPublishedUpdate")}</Text>{role === "BURSAR" ? <Text style={styles.emptyBody}>Result information is not part of the bursar workspace.</Text> : resultUpdates.length ? resultUpdates.map((item) => <View key={item.id} style={styles.updateRow}><Text style={styles.taskTitle}>{item.studentName ? `${item.studentName} · ` : ""}{item.schoolClass?.name} · {item.period?.name}</Text><Text style={styles.recordMeta}>Published result · {item.period?.academicYear?.name}{item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleDateString(language.startsWith("fr") ? "fr-FR" : "en-GB")}` : ""}</Text></View>) : <Text style={styles.emptyBody}>There are no published result updates for your authorized classes or linked child.</Text>}{role !== "BURSAR" && <Pressable accessibilityRole="button" onPress={() => onSelect("results")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{t("results")}</Text></Pressable>}</View></View>}
    {tab === "settings" ? <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.dangerButton}><Text style={styles.dangerButtonText}>Sign out</Text></Pressable> : null}
  </>;
}

async function loadMobilePage(tab: string, query: string, page: number, peopleView: "students" | "staff") {
  const route = tab === "people" ? peopleView : tab === "students" ? "students" : tab === "classes" || tab === "academics" ? "classes" : tab === "results" ? "results" : "assignments";
  const session = await readSession();
  if (!session) throw new Error("Session ended");
  const queryString = new URLSearchParams({ page: String(page), pageSize: "20" });
  if ((tab === "students" || tab === "people") && query.trim()) queryString.set("query", query.trim());
  const { response } = await authenticatedFetch(`/v1/mobile/${route}?${queryString.toString()}`, session);
  if (!response.ok) throw new Error("Could not load school records");
  const body = await response.json() as { data: MobileRow[]; pagination: { page: number; totalPages: number } };
  return { data: body.data, pagination: body.pagination };
}

type RosterStudent = { enrollmentId: string; studentId: string; matricule: string; fullName: string; score: number | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; version: number };
type AssessmentRoster = { assessment: { id: string; maxMark: number; className: string; subjectName: string; periodName: string; academicYear: string }; locked: boolean; students: RosterStudent[] };

function AssessmentEntry({ assessmentId, onBack }: { assessmentId: string; onBack: () => void }) {
  const [roster, setRoster] = useState<AssessmentRoster | null>(null);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, RosterStudent["status"]>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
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
        setStatusDrafts(Object.fromEntries(result.data.students.map((student) => [student.enrollmentId, student.status])));
      }
    }).catch((caught: unknown) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "The assigned roster could not be loaded."); });
    return () => { cancelled = true; };
  }, [assessmentId]);

  async function save(student: RosterStudent) {
    const rawScore = scoreDrafts[student.enrollmentId]?.trim() ?? "";
    const score = rawScore ? Number(rawScore) : null;
    if (rawScore && (!Number.isFinite(score) || score! < 0 || score! > (roster?.assessment.maxMark ?? 20))) {
      setError(`Enter a score from 0 to ${roster?.assessment.maxMark ?? 20}.`);
      return;
    }
    setSaving(student.enrollmentId);
    setError("");
    try {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const nextStatus = score === null ? statusDrafts[student.enrollmentId] ?? "MISSING" : "SCORED";
      const { response } = await authenticatedFetch("/v1/mobile/marks", session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ assessmentId, enrollmentId: student.enrollmentId, score: nextStatus === "SCORED" ? score : null, status: nextStatus, expectedVersion: student.version }) });
      const result = await response.json().catch(() => null) as { data?: { score: number | null; status: RosterStudent["status"]; version: number }; message?: string } | null;
      if (!response.ok || !result?.data) throw new Error(result?.message ?? "The mark was not saved. Refresh and review the mark before retrying.");
      setRoster((current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === student.enrollmentId ? { ...item, score: result.data!.score, status: result.data!.status, version: result.data!.version } : item) } : current);
      setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: result.data!.status }));
      Alert.alert("Mark saved", "The school record was updated.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The mark was not saved."); }
    finally { setSaving(null); }
  }

  if (!roster) return <View style={styles.rosterState}>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : <ActivityIndicator color={colors.forest} accessibilityLabel="Loading assessment roster" />}<Pressable accessibilityRole="button" onPress={onBack} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Back to assessments</Text></Pressable></View>;
  return <View style={styles.rosterWrap}>
    <Pressable accessibilityRole="button" onPress={onBack} style={styles.backToAssignments}><Text style={styles.backToAssignmentsText}>‹ Back to assessments</Text></Pressable>
    <View style={styles.rosterHeading}><Text style={styles.recordTitle}>{roster.assessment.className} · {roster.assessment.subjectName}</Text><Text style={styles.recordMeta}>{roster.assessment.periodName} · {roster.assessment.academicYear} · out of {roster.assessment.maxMark}</Text></View>
    {roster.locked && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>This result run is locked. Marks are read-only until an authorized school leader reopens it.</Text></View>}
    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    {roster.students.map((student) => <View key={student.enrollmentId} style={styles.markRow}>
      <View style={styles.markIdentity}><Text style={styles.recordTitle}>{student.fullName}</Text><Text style={styles.recordMeta}>{student.matricule} · {student.status.toLowerCase()}</Text></View>
      <TextInput value={scoreDrafts[student.enrollmentId] ?? ""} onChangeText={(value) => setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: value }))} editable={!roster.locked && saving !== student.enrollmentId} keyboardType="decimal-pad" accessibilityLabel={`${student.fullName} mark out of ${roster.assessment.maxMark}`} placeholder="—" style={styles.markInput} />
      <Pressable accessibilityRole="button" accessibilityLabel={statusDrafts[student.enrollmentId] === "ABSENT" ? `Remove absent status for ${student.fullName}` : `Mark ${student.fullName} absent`} accessibilityState={{ selected: statusDrafts[student.enrollmentId] === "ABSENT", disabled: roster.locked }} disabled={roster.locked} onPress={() => { setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === "ABSENT" ? "MISSING" : "ABSENT" })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={[styles.absentButton, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentButtonSelected]}><Text style={[styles.absentText, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentTextSelected]}>Absent</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Save mark for ${student.fullName}`} accessibilityState={{ disabled: roster.locked || saving === student.enrollmentId, busy: saving === student.enrollmentId }} disabled={roster.locked || saving === student.enrollmentId} onPress={() => void save(student)} style={[styles.markSaveButton, roster.locked && styles.markSaveDisabled]}>{saving === student.enrollmentId ? <ActivityIndicator color="white" /> : <Text style={styles.markSaveText}>Save</Text>}</Pressable>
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
  if (tab === "classes") return [record.level, `${record.learnerCount ?? 0} learners`, record.subjects?.join(", ")].filter(Boolean).join(" · ");
  if (tab === "marks" || tab === "academic-work") return record.assessments?.length ? record.assessments.map((item) => `${item.name} · ${item.periodName}`).join("  /  ") : "No assessments have been configured for this offering.";
  if (tab === "results" && record.studentName) return [record.period?.name, record.period?.academicYear?.name, record.publishedAt ? `Published ${new Date(record.publishedAt).toLocaleDateString(language.startsWith("fr") ? "fr-FR" : "en-GB")}` : record.status?.toLowerCase(), ...(record.marks ?? []).map((mark) => `${mark.subject}: ${mark.score === null ? mark.status.toLowerCase() : mark.score}`)].filter(Boolean).join(" · ");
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
  searchBox: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 8, marginTop: space.lg, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, searchGlyph: { fontSize: 21, color: colors.muted }, searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontFamily: fontFamily.regular }, recordsList: { marginTop: space.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, recordRow: { minHeight: 70, paddingHorizontal: 13, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, recordCopy: { flex: 1 }, recordTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 14 }, recordMeta: { fontFamily: fontFamily.regular, marginTop: 4, color: colors.muted, fontSize: 12, lineHeight: 18 }, listSpinner: { margin: 20 }, listState: { alignItems: "center", paddingHorizontal: 18, paddingVertical: 22 }, loadMoreButton: { minHeight: 48, margin: 10, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: "#edf5ef" }, moduleEmpty: { alignItems: "center", marginTop: space.lg, paddingHorizontal: space.lg, paddingVertical: space.xl, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }, emptyIcon: { width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: "#edf5ef" }, emptyIconText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 17 }, emptyTitle: { fontFamily: fontFamily.display, marginTop: 13, color: colors.ink, fontSize: 18, textAlign: "center", fontWeight: "700" }, emptyBody: { fontFamily: fontFamily.regular, maxWidth: 460, marginTop: 7, color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center" }, secondaryButton: { minHeight: 48, justifyContent: "center", marginTop: 17, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md }, secondaryButtonText: { fontFamily: fontFamily.bold, color: colors.forest }, readOnlyBox: { width: "100%", marginTop: 14, padding: 12, borderRadius: radius.sm, backgroundColor: "#f1f5f1" }, readOnlyText: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 12, lineHeight: 18 }, updateRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, profileCard: { marginTop: 12, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, infoEyebrow: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11, letterSpacing: 0.6 }, profileName: { fontFamily: fontFamily.display, marginTop: 12, color: colors.ink, fontSize: 20, fontWeight: "700" }, profileDetail: { fontFamily: fontFamily.regular, marginTop: 8, color: colors.muted, fontSize: 14 }, related: { marginTop: space.xl }, relatedRow: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.line }, relatedLabel: { fontFamily: fontFamily.semibold, color: colors.ink, fontSize: 14 },
  tabBar: { minHeight: 66, paddingHorizontal: 3, paddingTop: 5, paddingBottom: 4, flexDirection: "row", justifyContent: "space-around", borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }, tabBarTablet: { width: "100%", maxWidth: 1080, alignSelf: "center", paddingHorizontal: space.xl }, tab: { flex: 1, minWidth: 52, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 12 }, tabActive: { backgroundColor: "#edf5ef" }, tabIcon: { fontFamily: fontFamily.bold, minHeight: 23, color: colors.muted, fontSize: 19, textAlign: "center" }, tabIconActive: { color: colors.forest }, tabLabel: { fontFamily: fontFamily.medium, maxWidth: "100%", color: colors.muted, fontSize: 10 }, tabLabelActive: { fontFamily: fontFamily.bold, color: colors.forest },
  peopleSwitch: { flexDirection: "row", gap: 6, marginTop: space.lg, padding: 4, borderRadius: radius.md, backgroundColor: "#e9eee9" }, peopleSwitchButton: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", borderRadius: radius.sm }, peopleSwitchButtonActive: { backgroundColor: colors.surface }, peopleSwitchText: { fontFamily: fontFamily.semibold, color: colors.muted, fontSize: 13 }, peopleSwitchTextActive: { fontFamily: fontFamily.bold, color: colors.forest },
  offeringCard: { padding: 13, borderBottomWidth: 1, borderBottomColor: colors.line }, assessmentRow: { minHeight: 56, marginTop: 8, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", borderRadius: radius.sm, backgroundColor: "#f5f8f5" }, assessmentTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 13 }, rosterWrap: { marginTop: 10 }, rosterState: { alignItems: "center", padding: 18 }, backToAssignments: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" }, backToAssignmentsText: { fontFamily: fontFamily.bold, color: colors.forest }, rosterHeading: { padding: 13, borderRadius: radius.md, backgroundColor: "#edf5ef" }, markRow: { minHeight: 74, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }, markIdentity: { flex: 1, minWidth: 70 }, markInput: { width: 62, minHeight: 48, paddingHorizontal: 8, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, color: colors.ink, textAlign: "center", fontFamily: fontFamily.semibold }, absentButton: { minWidth: 58, minHeight: 48, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface }, absentButtonSelected: { borderColor: colors.warning, backgroundColor: "#fff3d8" }, absentText: { fontFamily: fontFamily.semibold, color: colors.muted, fontSize: 10 }, absentTextSelected: { color: colors.warning }, markSaveButton: { minWidth: 60, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.forest }, markSaveDisabled: { opacity: 0.5 }, markSaveText: { fontFamily: fontFamily.bold, color: colors.surface }, errorText: { fontFamily: fontFamily.medium, marginTop: 10, padding: 10, borderRadius: radius.sm, color: colors.danger, backgroundColor: "#fff0ef" },
  warning: { marginTop: 14, padding: 13, borderRadius: radius.md, backgroundColor: "#fff3d8" }, warningTitle: { fontFamily: fontFamily.bold, color: "#70430b" }, cardBody: { fontFamily: fontFamily.regular, marginTop: 6, color: colors.muted, lineHeight: 19 }, dangerButton: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center", marginTop: 14, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: "#fff0ef" }, dangerButtonText: { fontFamily: fontFamily.bold, color: colors.danger }, errorPane: { width: "100%", maxWidth: 560, alignSelf: "center", padding: space.lg }, button: { minHeight: 50, alignSelf: "flex-start", minWidth: 148, marginTop: space.xl, paddingHorizontal: 18, borderRadius: radius.md, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }, buttonText: { fontFamily: fontFamily.extraBold, color: "white", fontWeight: "800" },
  familyHome: { gap: 12 }, familyWelcome: { padding: 17, borderRadius: radius.md, backgroundColor: "#eaf4ed" }, familyEyebrow: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11, letterSpacing: 0.8 }, familyTitle: { fontFamily: fontFamily.display, marginTop: 7, color: colors.ink, fontSize: 21, fontWeight: "700" }, familyCopy: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.muted, fontSize: 13, lineHeight: 19 }, familySectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }, familyCount: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 }, childCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, childAvatar: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 21, backgroundColor: "#eaf4ed" }, childAvatarText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, childCopy: { flex: 1, minWidth: 0 }, childName: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 14 }, childMeta: { fontFamily: fontFamily.medium, marginTop: 3, color: colors.muted, fontSize: 11 }, childStatus: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.muted, fontSize: 11, lineHeight: 16 }, childAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: "#edf5ef" }, childActionText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, familySchool: { marginTop: 4, padding: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }, familySchoolLabel: { fontFamily: fontFamily.bold, color: colors.muted, fontSize: 11 }, familySchoolName: { fontFamily: fontFamily.display, marginTop: 5, color: colors.ink, fontSize: 16, fontWeight: "700", textTransform: "capitalize" }, familyChildPicker: { marginTop: space.md }, familyPickerLabel: { fontFamily: fontFamily.medium, marginBottom: 6, color: colors.muted, fontSize: 12 }, childChips: { gap: 7, paddingRight: 10 }, childChip: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, childChipActive: { borderColor: colors.forest, backgroundColor: "#eaf4ed" }, childChipText: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 }, childChipTextActive: { fontFamily: fontFamily.bold, color: colors.forest }, profileLayout: { gap: 12 }, profileHero: { minHeight: 116, flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }, profileHeroAvatar: { width: 64, height: 64, alignItems: "center", justifyContent: "center", borderRadius: 32, backgroundColor: colors.forest }, profileHeroInitials: { fontFamily: fontFamily.bold, color: colors.surface, fontSize: 18 }, profileHeroCopy: { flex: 1, minWidth: 0 }, rolePill: { alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: "#eaf4ed" }, rolePillText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11 }, profileDetailRow: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, profileDetailLabel: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 13 }, profileDetailValue: { fontFamily: fontFamily.semibold, flexShrink: 1, color: colors.ink, fontSize: 13, textAlign: "right", textTransform: "capitalize" }, profileSectionTitle: { fontFamily: fontFamily.display, marginTop: 8, color: colors.ink, fontSize: 17, fontWeight: "700" },
  modalScrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(12, 24, 18, 0.42)" }, sheet: { maxHeight: "85%", paddingHorizontal: space.md, paddingTop: 9, paddingBottom: space.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface }, sheetTablet: { width: "100%", maxWidth: 680, alignSelf: "center", borderRadius: 24 }, sheetHandle: { width: 38, height: 4, alignSelf: "center", borderRadius: 3, backgroundColor: colors.line }, sheetTitle: { fontFamily: fontFamily.display, marginTop: space.md, color: colors.ink, fontSize: 22, fontWeight: "700" }, sheetRow: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.line }, sheetRowText: { fontFamily: fontFamily.semibold, color: colors.ink }, cancelButton: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 12, borderRadius: radius.md, backgroundColor: "#edf5ef" }, cancelText: { fontFamily: fontFamily.bold, color: colors.forest },
});
