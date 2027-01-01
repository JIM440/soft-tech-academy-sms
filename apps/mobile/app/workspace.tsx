import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useInfiniteQuery, useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    { key: "marks", label: "Marks", icon: "✎" }, { key: "results", label: "Results", icon: "▥" },
  ],
  PRINCIPAL: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "people", label: "People", icon: "♙" },
    { key: "results", label: "Results", icon: "▥" }, { key: "academics", label: "Academics", icon: "▤" },
  ],
  EXAM_OFFICER: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "results", label: "Results", icon: "▥" },
    { key: "academic-work", label: "Academic work", icon: "▤" },
  ],
  BURSAR: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "students", label: "Students", icon: "♙" },
    { key: "fees", label: "Fees", icon: "XAF" },
  ],
  PARENT: [
    { key: "home", label: "Home", icon: "⌂" }, { key: "results", label: "Results", icon: "▥" },
  ],
};

const roleMore: Record<string, Tab[]> = {
  TEACHER: [{ key: "students", label: "Students", icon: "♙" }, { key: "documents", label: "Documents", icon: "▧" }, { key: "reports", label: "Report cards", icon: "▤" }],
  SCHOOL_ADMIN: [{ key: "fees", label: "Fees", icon: "XAF" }, { key: "classes", label: "Classes", icon: "▤" }, { key: "documents", label: "Documents", icon: "▧" }, { key: "reports", label: "Report cards", icon: "▥" }],
  PRINCIPAL: [{ key: "classes", label: "Classes", icon: "▤" }, { key: "students", label: "Students", icon: "♙" }, { key: "documents", label: "Documents", icon: "▧" }, { key: "reports", label: "Report cards", icon: "▥" }],
  EXAM_OFFICER: [{ key: "students", label: "Students", icon: "♙" }, { key: "classes", label: "Classes", icon: "▤" }, { key: "documents", label: "Documents", icon: "▧" }, { key: "reports", label: "Report cards", icon: "▤" }],
  BURSAR: [{ key: "documents", label: "Documents", icon: "▧" }, { key: "reports", label: "Report cards", icon: "▤" }],
  PARENT: [{ key: "reports", label: "Report cards", icon: "▤" }],
};

const refreshQueryKeys: Record<string, string[]> = { home: ["mobile-workspace", "mobile-linked-children"], settings: ["mobile-result-updates"], fees: ["mobile-fee-accounts"], academics: ["mobile-academic-sections"], students: ["mobile-records", "mobile-student-options"], people: ["mobile-records"], classes: ["mobile-records"], results: ["mobile-records", "mobile-result-options", "mobile-linked-children"], "academic-work": ["mobile-records", "mobile-result-options"], documents: ["mobile-records"], reports: ["mobile-records"] };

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
  const [selected, setSelected] = useState("home");
  const [moreOpen, setMoreOpen] = useState(false);
  const [signOutConfirmationOpen, setSignOutConfirmationOpen] = useState(false);
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const mobileFetching = useIsFetching({ predicate: (query) => refreshQueryKeys[selected]?.includes(String(query.queryKey[0])) ?? false });

  const workspaceQuery = useQuery({
    queryKey: ["mobile-workspace", tenantSlug ?? "session"],
    queryFn: async () => {
    const session = await readSession();
    if (!session) throw new Error("Your session has ended. Sign in again.");
    const { response, session: activeSession } = await authenticatedFetch("/v1/auth/school/me", session);
    const data = await response.json().catch(() => ({})) as { data?: Member; code?: string; message?: string };
    if (!response.ok || !data.data) {
      const error = new Error(data.message ?? "Could not load your school account.") as Error & { code?: string };
      error.code = data.code;
      throw error;
    }
    if (!canUseMobileWorkspace(data.data.role) || !roleTabs[data.data.role]) {
      await clearSession();
      clear();
      return { kind: "web-only" as const, member: data.data, overview: [] as OverviewCard[] };
    }
    setSession(activeSession?.tenantSlug ?? session.tenantSlug, data.data);
    let cards: OverviewCard[] = [];
    if (activeSession) {
      const { response: overviewResponse } = await authenticatedFetch("/v1/mobile/overview", activeSession);
      const overviewBody = await overviewResponse.json().catch(() => ({})) as { data?: { cards: OverviewCard[] }; code?: string; message?: string };
      if (!overviewResponse.ok && overviewBody.code === "SUBSCRIPTION_COVERAGE_REQUIRED") {
        const error = new Error(overviewBody.message ?? "Subscription coverage is required.") as Error & { code?: string };
        error.code = overviewBody.code;
        throw error;
      }
      if (overviewResponse.ok) {
        cards = overviewBody.data?.cards ?? [];
      }
    }
    return { kind: "ready" as const, member: data.data, overview: cards };
    },
    retry: 1,
    staleTime: 30_000,
  });
  const signOutMutation = useMutation({
    mutationFn: async () => {
      const session = await readSession();
      if (session) await revokeSession(session);
      else await clearSession();
    },
    onSuccess: () => {
      clear();
      router.replace("/");
    },
  });

  const member = workspaceQuery.data?.member ?? null;
  const overview = workspaceQuery.data?.overview ?? [];
  const status = workspaceQuery.isPending ? "loading" : workspaceQuery.isError ? ((workspaceQuery.error as Error & { code?: string }).code === "SUBSCRIPTION_COVERAGE_REQUIRED" ? "coverage-blocked" : "error") : workspaceQuery.data?.kind === "web-only" ? "web-only" : "ready";
  useEffect(() => { if (workspaceQuery.isError && (workspaceQuery.error instanceof Error && workspaceQuery.error.message.includes("session has ended"))) router.replace("/"); }, [router, workspaceQuery.error, workspaceQuery.isError]);
  useEffect(() => { if (status === "ready" && !tenantSlug) router.replace("/"); }, [router, status, tenantSlug]);

  function signOut() { signOutMutation.mutate(); }
  const refreshWorkspace = useCallback(() => {
    if (selected === "marks") return Promise.resolve();
    const keys = refreshQueryKeys[selected] ?? [];
    return Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key], refetchType: "active" })));
  }, [queryClient, selected]);
  function confirmSignOut() {
    setSignOutConfirmationOpen(true);
  }

  if (status === "loading") return <View style={styles.loading}><ActivityIndicator color={colors.forest} accessibilityLabel={t("loadingWorkspace")} /></View>;
  if (status === "error" || status === "web-only" || status === "coverage-blocked") return (
    <View style={styles.canvas}>
      <View style={styles.errorPane}>
        <BrandMark size={44} />
        <Text style={styles.heading}>{status === "web-only" ? "Use the web workspace" : status === "coverage-blocked" ? "Subscription coverage required" : t("sessionUnavailable")}</Text>
        <Text style={styles.sub}>{status === "web-only" ? webWorkspaceMessage : status === "coverage-blocked" ? "This institution does not have active subscription coverage. Contact SoftTech support." : t("sessionUnavailableHint")}</Text>
        {status === "error" && <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => { void workspaceQuery.refetch(); }}><Text style={styles.secondaryButtonText}>{i18n.language.startsWith("fr") ? "Réessayer" : "Try again"}</Text></Pressable>}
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
            <Pressable accessibilityRole="button" accessibilityLabel="Open profile and settings" onPress={() => setSelected("settings")} style={styles.settingsButton}><View style={styles.avatar}><Image source={require("../assets/default-profile.png")} style={styles.avatarImage} accessibilityIgnoresInvertColors /></View><Text style={styles.settingsLabel}>Settings</Text></Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={[styles.scroll, tablet && styles.scrollTablet]} keyboardShouldPersistTaps="handled" refreshControl={selected === "marks" ? undefined : <RefreshControl refreshing={mobileFetching > 0 && !workspaceQuery.isPending} onRefresh={() => void refreshWorkspace()} tintColor={colors.forest} colors={[colors.forest]} />}>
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
          {[...tabs, { key: "more", label: "More", icon: "⋯" }].map((tab) => {
            const active = tab.key === selected;
            const moreItems = roleMore[role] ?? [];
            const selectedInMore = tab.key === "more" && moreItems.some((item) => item.key === selected);
            return <Pressable key={tab.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: active || selectedInMore }} onPress={() => tab.key === "more" ? setMoreOpen(true) : setSelected(tab.key)} style={[styles.tab, (active || selectedInMore) && styles.tabActive]}>
              <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{tab.icon}</Text>
              <Text numberOfLines={1} style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </Pressable>;
          })}
        </View>
      </View>
      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={() => setMoreOpen(false)}>
        <View style={styles.modalScrim}><Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close More menu" onPress={() => setMoreOpen(false)} /><View style={styles.sheet}><View style={styles.sheetHandle}/><Text style={styles.sheetTitle}>More</Text><Text style={styles.sheetSubtitle}>Other tools for your role</Text>{[...(roleMore[role] ?? []), { key: "settings", label: "Profile & settings", icon: "⚙" }].map((item) => <Pressable key={item.key} accessibilityRole="button" onPress={() => { setSelected(item.key); setMoreOpen(false); }} style={styles.sheetRow}><Text style={styles.sheetRowIcon}>{item.icon}</Text><Text style={styles.sheetRowText}>{item.label}</Text><Text style={styles.sheetChevron}>›</Text></Pressable>)}</View></View>
      </Modal>
      <ConfirmSheet visible={signOutConfirmationOpen} title={t("signOut")} description={i18n.language.startsWith("fr") ? "Voulez-vous vous déconnecter de votre compte scolaire ?" : "Do you want to sign out of your school account?"} cancelLabel={i18n.language.startsWith("fr") ? "Annuler" : "Cancel"} confirmLabel={t("signOut")} destructive onCancel={() => setSignOutConfirmationOpen(false)} onConfirm={() => { setSignOutConfirmationOpen(false); void signOut(); }} />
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
  const childrenQuery = useQuery({ queryKey: ["mobile-linked-children", tenantSlug], queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/mobile/children", session, { signal }); const result = await response.json().catch(() => ({})) as { data?: LinkedChild[]; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load linked children."); return result.data; }, staleTime: 30_000, retry: 1 });
  const children = childrenQuery.data ?? [];
  return <View style={styles.familyHome}>
    <View style={styles.familyWelcome}><Text style={styles.familyEyebrow}>{t("familyEyebrow")}</Text><Text style={styles.familyTitle}>{t("familyTitle")}</Text><Text style={styles.familyCopy}>{t("familyCopy")}</Text></View>
    <View style={styles.familySectionHead}><Text style={styles.sectionTitle}>{t("linkedChildren")}</Text><Text style={styles.familyCount}>{childrenQuery.isPending ? "…" : `${children.length} ${t(children.length === 1 ? "child" : "children")}`}</Text></View>
    {childrenQuery.isPending ? <ActivityIndicator color={colors.forest} accessibilityLabel={t("loadingWorkspace")} /> : childrenQuery.isError ? <View style={styles.profileCard}><Text accessibilityRole="alert" style={styles.errorText}>{childrenQuery.error.message}</Text><Pressable accessibilityRole="button" onPress={() => void childrenQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : children.length ? children.map((child) => <View key={child.id} style={styles.childCard}><View style={styles.childAvatar}><Text style={styles.childAvatarText}>{child.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text></View><View style={styles.childCopy}><Text style={styles.childName}>{child.fullName}</Text><Text style={styles.childMeta}>{[child.class, child.academicYear, child.matricule].filter(Boolean).join(" · ")}</Text><Text style={styles.childStatus}>{t("familyResultsHint")}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`${t("results")} · ${child.fullName}`} onPress={() => onSelect("results")} style={styles.childAction}><Text style={styles.childActionText}>{t("reports")}</Text></Pressable></View>) : <View style={styles.profileCard}><Text style={styles.emptyTitle}>{t("familyEmptyTitle")}</Text><Text style={styles.emptyBody}>{t("familyEmptyBody")}</Text></View>}
    <View style={styles.familySchool}><Text style={styles.familySchoolLabel}>{t("familyInstitution")}</Text><Text style={styles.familySchoolName}>{tenantSlug?.replaceAll("-", " ") ?? "School account"}</Text><Text style={styles.familyCopy}>{member.fullName}. {t("familyPrivacy")}</Text></View>
  </View>;
}

function ModuleContent({ role, tab, member, tenantSlug, language, onLanguageChange, query, onQuery, onSelect, onSignOut }: { role: string; tab: string; member: Member; tenantSlug: string | null; language: string; onLanguageChange: () => void; query: string; onQuery: (value: string) => void; onSelect: (key: string) => void; onSignOut: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [peopleView, setPeopleView] = useState<"students" | "staff">("students");
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const resultUpdatesQuery = useQuery({ queryKey: ["mobile-result-updates", tenantSlug, role, peopleView], enabled: tab === "settings" && role !== "BURSAR", queryFn: async ({ signal }) => (await loadMobilePage("results", "", 1, peopleView, {}, signal)).data.filter((item) => item.status === "PUBLISHED").slice(0, 1), staleTime: 30_000, retry: 1 });
  const resultUpdates = resultUpdatesQuery.data ?? [];
  const [activeChild, setActiveChild] = useState<string>("all");
  const [sectionFilter, setSectionFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [settledQuery, setSettledQuery] = useState(query.trim());
  useEffect(() => { const timer = setTimeout(() => setSettledQuery(query.trim()), 320); return () => clearTimeout(timer); }, [query]);
  useEffect(() => { setSelectedAssessmentId(null); }, [tab]);
  const linkedChildrenQuery = useQuery({ queryKey: ["mobile-linked-children", tenantSlug, role], enabled: role === "PARENT", queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/mobile/children", session, { signal }); const result = await response.json().catch(() => ({})) as { data?: LinkedChild[]; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load linked children."); return result.data; }, staleTime: 30_000, retry: 1 });
  const linkedChildren = linkedChildrenQuery.data ?? [];
  const contextQuery = useQuery({ queryKey: ["mobile-result-options", tenantSlug, role], enabled: role !== "PARENT", queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/results/options", session, { signal }); const result = await response.json().catch(() => ({})) as { data?: ResultOptions; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load academic options."); return result.data; }, staleTime: 60_000, retry: 1 });
  const contextOptions = contextQuery.data ?? null;
  const isList = ["students", "people", "classes", "academics", "academic-work", "documents", "reports", "marks", "results"].includes(tab);
  const listTab = ["students", "people", "classes", "academics", "academic-work", "marks", "results"].includes(tab);
  const listQuery = useInfiniteQuery({
    queryKey: ["mobile-records", tenantSlug, role, tab, peopleView, settledQuery, sectionFilter, classFilter, yearFilter],
    enabled: listTab,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => loadMobilePage(tab, settledQuery, pageParam, peopleView, { sectionId: sectionFilter, classId: classFilter, academicYearId: yearFilter }, signal),
    getNextPageParam: (lastPage) => lastPage.pagination.page < lastPage.pagination.totalPages ? lastPage.pagination.page + 1 : undefined,
    staleTime: 20_000,
    retry: 1,
  });
  const searchSettling = settledQuery !== query.trim();
  const records = searchSettling ? [] : listQuery.data?.pages.flatMap((result) => result.data) ?? [];
  const page = listQuery.data?.pages.at(-1)?.pagination.page ?? 1;
  const totalPages = listQuery.data?.pages.at(-1)?.pagination.totalPages ?? 1;
  const listStatus = !listTab ? "idle" : searchSettling || listQuery.isPending ? "loading" : listQuery.isError && !listQuery.data ? "error" : listQuery.isFetchingNextPage ? "loading" : "ready";

  const loadMore = () => { if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) void listQuery.fetchNextPage(); };
  const readOnlyNote = tab === "marks" ? "Only classes and assessments assigned to you can be edited. Approved results stay locked." : tab === "results" ? "Only result actions granted to your school role are available. Approval and publication require an online connection." : tab === "fees" ? "The school records payments received outside this app. This view does not process payments." : "Records are always scoped to your institution and role.";
  return <>
    {tab === "fees" && <MobileFeeLedger role={role} tenantSlug={tenantSlug} />}
    {tab === "people" && <View style={styles.peopleSwitch}>{(["students", "staff"] as const).map((view) => <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected: peopleView === view }} onPress={() => { setPeopleView(view); onQuery(""); }} style={[styles.peopleSwitchButton, peopleView === view && styles.peopleSwitchButtonActive]}><Text style={[styles.peopleSwitchText, peopleView === view && styles.peopleSwitchTextActive]}>{view === "students" ? "Students" : "Staff"}</Text></Pressable>)}</View>}
    {isList && ["students", "people"].includes(tab) && <View style={styles.searchBox}><Text style={styles.searchGlyph}>⌕</Text><TextInput value={query} onChangeText={onQuery} placeholder="Search this list" placeholderTextColor={colors.muted} style={styles.searchInput} accessibilityLabel="Search this list" /></View>}
    {listTab && contextOptions && role !== "PARENT" && !(tab === "people" && peopleView === "staff") && <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(true)} style={filterStyles.filterTrigger}><Text style={filterStyles.filterTriggerText}>Filters{sectionFilter || classFilter || yearFilter ? ` · ${[sectionFilter, classFilter, yearFilter].filter(Boolean).length} active` : ""}</Text><Text style={filterStyles.filterTriggerChevron}>⌄</Text></Pressable>}
    {listTab && contextOptions && role !== "PARENT" && !(tab === "people" && peopleView === "staff") && <MobileFiltersSheet visible={filtersOpen} options={contextOptions} sectionId={sectionFilter} classId={classFilter} academicYearId={yearFilter} onClose={() => setFiltersOpen(false)} onApply={(next) => { setSectionFilter(next.sectionId); setClassFilter(next.classId); setYearFilter(next.academicYearId); setFiltersOpen(false); }} />}
    {(tab === "students" || (tab === "people" && peopleView === "students")) && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StudentCreator onCreated={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, tab, peopleView] }); }} />}
    {tab === "people" && peopleView === "staff" && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StaffCreator onCreated={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, tab, peopleView] }); }} />}
    {listTab && tab === "results" && role === "PARENT" && <View style={styles.familyChildPicker}><Text style={styles.familyPickerLabel}>{t("showingReportsFor")}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}><Pressable accessibilityRole="button" accessibilityState={{ selected: activeChild === "all" }} onPress={() => setActiveChild("all")} style={[styles.childChip, activeChild === "all" && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === "all" && styles.childChipTextActive]}>{t("allChildren")}</Text></Pressable>{linkedChildren.map((child) => <Pressable key={child.id} accessibilityRole="button" accessibilityState={{ selected: activeChild === child.fullName }} onPress={() => setActiveChild(child.fullName)} style={[styles.childChip, activeChild === child.fullName && styles.childChipActive]}><Text style={[styles.childChipText, activeChild === child.fullName && styles.childChipTextActive]}>{child.fullName}</Text></Pressable>)}</ScrollView></View>}
    {tab === "results" && ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(role) && <ResultRunCreator onCreated={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, "results"] }); }} />}
    {tab === "academics" && <AcademicSectionsSummary tenantSlug={tenantSlug} />}
    {listTab && <View style={styles.recordsList}>
      {listStatus === "loading" && records.length === 0 ? <View style={styles.loadingList} accessibilityLabel="Loading records" accessibilityRole="progressbar">{[1, 2, 3].map((item) => <View key={item} style={styles.loadingRecord}><View style={styles.loadingAvatar} /><View style={styles.loadingCopy}><View style={styles.loadingLinePrimary} /><View style={styles.loadingLineSecondary} /></View></View>)}</View> : null}
      {listStatus === "error" && <View style={styles.listState}><Text style={styles.emptyTitle}>Could not load records</Text><Text style={styles.emptyBody}>Check your connection and try again.</Text><Pressable accessibilityRole="button" onPress={() => { void listQuery.refetch(); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View>}
      {listQuery.isError && records.length > 0 && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Showing previously loaded results. Refresh failed; check your connection and retry.</Text><Pressable accessibilityRole="button" onPress={() => { void listQuery.refetch(); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry refresh</Text></Pressable></View>}
      {listStatus === "ready" && records.length === 0 && <View style={styles.listState}><Text style={styles.emptyTitle}>{tab === "people" && peopleView === "staff" ? "No active staff found" : emptyTitle(tab)}</Text><Text style={styles.emptyBody}>{tab === "people" && peopleView === "staff" ? "Active school staff accounts will appear here." : emptyDescription(tab, role)}</Text></View>}
      {tab === "marks" && selectedAssessmentId ? <AssessmentEntry assessmentId={selectedAssessmentId} tenantId={member.tenantId ?? ""} actorId={member.id ?? ""} onBack={() => setSelectedAssessmentId(null)} /> : records.filter((record) => tab !== "results" || role !== "PARENT" || activeChild === "all" || record.studentName === activeChild).map((record) => tab === "marks" ? <View key={record.id} style={styles.offeringCard}><Text style={styles.recordTitle}>{recordTitle(record, tab, peopleView)}</Text><Text style={styles.recordMeta}>{`Coefficient ${record.coefficient ?? 1} · max ${record.maxMark ?? 20}`}</Text>{record.assessments?.length ? record.assessments.map((assessment) => <Pressable key={assessment.id} accessibilityRole="button" onPress={() => setSelectedAssessmentId(assessment.id)} style={styles.assessmentRow}><View style={styles.recordCopy}><Text style={styles.assessmentTitle}>{assessment.name}</Text><Text style={styles.recordMeta}>{assessment.periodName} · {assessment.marksEntered} marks on file · / {assessment.maxMark}</Text></View><Text style={styles.chevron}>›</Text></Pressable>) : <Text style={styles.emptyBody}>No assessments have been configured for this subject.</Text>}</View> : <View key={record.id} style={styles.recordRow}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{recordTitle(record, tab === "academics" ? "classes" : tab, peopleView)}</Text><Text style={styles.recordMeta}>{recordDescription(record, tab === "academics" ? "classes" : tab, peopleView, language)}</Text>{(tab === "students" || (tab === "people" && peopleView === "students")) && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StudentLifecycleActions student={record} onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, tab, peopleView] }); }} />}{tab === "people" && peopleView === "staff" && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <StaffStatusAction staffId={record.id} status={record.status ?? "ACTIVE"} onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, tab, peopleView] }); }} />}{tab === "results" && role !== "PARENT" && <ResultRunActions runId={record.id} status={record.status ?? "DRAFT"} role={role} onRefresh={() => { void queryClient.invalidateQueries({ queryKey: ["mobile-records", tenantSlug, role, "results"] }); }} />}</View><Text style={styles.chevron}>›</Text></View>)}
      {listStatus === "error" && records.length > 0 && <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry loading more</Text></Pressable>}
      {listQuery.hasNextPage && <Pressable accessibilityRole="button" disabled={listQuery.isFetchingNextPage} onPress={() => void loadMore()} style={styles.loadMoreButton}><Text style={styles.secondaryButtonText}>Load more</Text></Pressable>}
      {listQuery.isFetchingNextPage && <ActivityIndicator style={styles.listSpinner} color={colors.forest} />}
    </View>}
    {!listTab && tab !== "settings" && <View style={styles.moduleEmpty}>
      <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>{tab === "fees" ? "XAF" : tab === "marks" ? "✎" : tab === "documents" || tab === "reports" ? "▧" : "▤"}</Text></View>
      <Text style={styles.emptyTitle}>{emptyTitle(tab)}</Text>
      <Text style={styles.emptyBody}>{emptyDescription(tab, role)}</Text>
      {tab === "marks" && <Pressable accessibilityRole="button" onPress={() => onSelect("classes")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>View my classes</Text></Pressable>}
      {tab === "results" && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{readOnlyNote}</Text></View>}
    </View>}
    {tab === "settings" && <View style={styles.profileLayout}><View style={styles.profileHero}><View style={styles.profileHeroAvatar}><Text style={styles.profileHeroInitials}>{member.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text></View><View style={styles.profileHeroCopy}><Text style={styles.profileName}>{member.fullName}</Text><Text style={styles.profileDetail}>{member.email}</Text><View style={styles.rolePill}><Text style={styles.rolePillText}>{roleNames[role]}</Text></View></View></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("accountDetails")}</Text><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>{t("familyInstitution")}</Text><Text style={styles.profileDetailValue}>{tenantSlug?.replaceAll("-", " ") ?? "Current institution"}</Text></View><View style={styles.profileDetailRow}><Text style={styles.profileDetailLabel}>Language</Text><Text style={styles.profileDetailValue}>{language === "fr" ? "Français" : "English"}</Text></View><Pressable accessibilityRole="button" onPress={onLanguageChange} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Change language · {language === "fr" ? "EN" : "FR"}</Text></Pressable></View><View style={styles.profileCard}><Text style={styles.infoEyebrow}>{t("resultNotifications")}</Text><Text style={styles.profileSectionTitle}>{t("latestPublishedUpdate")}</Text>{role === "BURSAR" ? <Text style={styles.emptyBody}>Result information is not part of the bursar workspace.</Text> : resultUpdates.length ? resultUpdates.map((item) => <View key={item.id} style={styles.updateRow}><Text style={styles.taskTitle}>{item.studentName ? `${item.studentName} · ` : ""}{item.schoolClass?.name} · {item.period?.name}</Text><Text style={styles.recordMeta}>Published result · {item.period?.academicYear?.name}{item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleDateString(language.startsWith("fr") ? "fr-FR" : "en-GB")}` : ""}</Text></View>) : <Text style={styles.emptyBody}>There are no published result updates for your authorized classes or linked child.</Text>}{role !== "BURSAR" && <Pressable accessibilityRole="button" onPress={() => onSelect("results")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{t("results")}</Text></Pressable>}</View><MobileSupportLinks locale={language.startsWith("fr") ? "fr" : "en"} tenantSlug={tenantSlug} member={member} /></View>}
    {tab === "settings" ? <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.dangerButton}><Text style={styles.dangerButtonText}>Sign out</Text></Pressable> : null}
  </>;
}

function ConfirmSheet({ visible, title, description, cancelLabel, confirmLabel, destructive = false, onCancel, onConfirm }: { visible: boolean; title: string; description: string; cancelLabel: string; confirmLabel: string; destructive?: boolean; onCancel: () => void; onConfirm: () => void }) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}><View style={styles.modalScrim}><Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={cancelLabel} onPress={onCancel} /><View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 12, space.xl) }]} accessibilityViewIsModal><View style={styles.sheetHandle} /><Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text><Text style={styles.sheetSubtitle}>{description}</Text><View style={{ flexDirection: "row", gap: 9, marginTop: 12 }}><Pressable accessibilityRole="button" onPress={onCancel} style={[styles.confirmAction, styles.confirmCancel]}><Text style={styles.secondaryButtonText}>{cancelLabel}</Text></Pressable><Pressable accessibilityRole="button" onPress={onConfirm} style={[styles.confirmAction, destructive ? styles.confirmDestructive : styles.confirmPrimary]}><Text style={destructive ? styles.confirmDestructiveText : styles.confirmPrimaryText}>{confirmLabel}</Text></Pressable></View></View></View></Modal>;
}

function MobileFiltersSheet({ visible, options, sectionId, classId, academicYearId, onClose, onApply }: { visible: boolean; options: ResultOptions; sectionId: string; classId: string; academicYearId: string; onClose: () => void; onApply: (value: { sectionId: string; classId: string; academicYearId: string }) => void }) {
  const { width } = useWindowDimensions();
  const [draftSectionId, setDraftSectionId] = useState(sectionId);
  const [draftClassId, setDraftClassId] = useState(classId);
  const [draftYearId, setDraftYearId] = useState(academicYearId);
  useEffect(() => { if (visible) { setDraftSectionId(sectionId); setDraftClassId(classId); setDraftYearId(academicYearId); } }, [visible, sectionId, classId, academicYearId]);
  const classes = options.classes.filter((item) => !draftSectionId || item.sectionId === draftSectionId);
  const years = options.academicYears.filter((item) => !draftSectionId || item.sectionId === draftSectionId);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.modalScrim}><Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} /><View style={[styles.sheet, width >= 760 && styles.sheetTablet]}><View style={styles.sheetHandle} /><View style={filterStyles.filterSheetHeading}><View><Text style={styles.sheetTitle}>Filter records</Text><Text style={styles.sheetSubtitle}>Choose filters, then apply them together.</Text></View><Pressable accessibilityRole="button" onPress={() => { setDraftSectionId(""); setDraftClassId(""); setDraftYearId(""); }}><Text style={filterStyles.filterResetText}>Clear</Text></Pressable></View><ScrollView style={filterStyles.filterSheetBody} keyboardShouldPersistTaps="handled">
    <Text style={styles.familyPickerLabel}>Section</Text><View style={filterStyles.filterChoiceWrap}><Pressable accessibilityRole="button" accessibilityState={{ selected: !draftSectionId }} onPress={() => { setDraftSectionId(""); setDraftClassId(""); setDraftYearId(""); }} style={[styles.childChip, !draftSectionId && styles.childChipActive]}><Text style={[styles.childChipText, !draftSectionId && styles.childChipTextActive]}>All sections</Text></Pressable>{options.sections.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: draftSectionId === item.id }} onPress={() => { setDraftSectionId(item.id); setDraftClassId(""); setDraftYearId(""); }} style={[styles.childChip, draftSectionId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, draftSectionId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</View>
    <Text style={styles.familyPickerLabel}>Academic year</Text><View style={filterStyles.filterChoiceWrap}><Pressable accessibilityRole="button" accessibilityState={{ selected: !draftYearId }} onPress={() => setDraftYearId("")} style={[styles.childChip, !draftYearId && styles.childChipActive]}><Text style={[styles.childChipText, !draftYearId && styles.childChipTextActive]}>All years</Text></Pressable>{years.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: draftYearId === item.id }} onPress={() => setDraftYearId(item.id)} style={[styles.childChip, draftYearId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, draftYearId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</View>
    <Text style={styles.familyPickerLabel}>Class</Text><View style={filterStyles.filterChoiceWrap}><Pressable accessibilityRole="button" accessibilityState={{ selected: !draftClassId }} onPress={() => setDraftClassId("")} style={[styles.childChip, !draftClassId && styles.childChipActive]}><Text style={[styles.childChipText, !draftClassId && styles.childChipTextActive]}>All classes</Text></Pressable>{classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: draftClassId === item.id }} onPress={() => setDraftClassId(item.id)} style={[styles.childChip, draftClassId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, draftClassId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</View>
  </ScrollView><View style={filterStyles.filterSheetActions}><Pressable accessibilityRole="button" onPress={onClose} style={filterStyles.filterCancelButton}><Text style={styles.secondaryButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={() => onApply({ sectionId: draftSectionId, classId: draftClassId, academicYearId: draftYearId })} style={filterStyles.filterApplyButton}><Text style={filterStyles.filterApplyText}>Apply filters</Text></Pressable></View></View></View></Modal>;
}

function MobileSupportLinks({ locale, tenantSlug, member }: { locale: "en" | "fr"; tenantSlug: string | null; member: Member }) {
  const extra = Constants.expoConfig?.extra as { privacyUrl?: string; siteUrl?: string; supportEmail?: string } | undefined;
  const privacyUrl = extra?.privacyUrl?.trim();
  const siteUrl = extra?.siteUrl?.trim();
  const supportEmail = extra?.supportEmail?.trim();
  const french = locale === "fr";
  const schoolName = tenantSlug?.replaceAll("-", " ") || (french ? "Mon établissement" : "My school");
  const subject = french ? "Demande de suppression des données SoftTech SMS" : "SoftTech SMS data deletion request";
  const body = [
    `${french ? "Établissement" : "School"}: ${schoolName}`,
    `${french ? "Demandeur" : "Requester"}: ${member.fullName}`,
    `${french ? "E-mail du compte" : "Account email"}: ${member.email}`,
    french ? "Je demande la suppression de mon compte ou de données associées. Merci de m’indiquer les vérifications ou autorisations nécessaires." : "I am requesting deletion of my account or associated data. Please tell me what verification or school authorization is required.",
  ].join("\n");
  const requestDeletion = async () => {
    if (!supportEmail) { Alert.alert(french ? "Contact indisponible" : "Support contact unavailable", french ? "Demandez à l’administration de votre établissement de transmettre la demande à SoftTech." : "Ask your school administrator to submit the request to SoftTech."); return; }
    try { await Linking.openURL(`mailto:${supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`); }
    catch { Alert.alert(french ? "E-mail indisponible" : "Email unavailable", `${french ? "Envoyez votre demande à" : "Send your request to"} ${supportEmail}.`); }
  };
  if (!privacyUrl && !supportEmail && !siteUrl) return null;
  return <View style={styles.profileCard}><Text style={styles.infoEyebrow}>{french ? "Assistance et confidentialité" : "Support and privacy"}</Text>{privacyUrl && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl).catch(() => Alert.alert(french ? "Politique indisponible" : "Could not open privacy information", french ? "Vérifiez votre connexion puis réessayez." : "Check your connection and try again.")); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{french ? "Politique de confidentialité" : "Privacy policy"}</Text></Pressable>}{siteUrl && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(`${siteUrl.replace(/\/+$/, "")}/${locale}/data-deletion`).catch(() => Alert.alert(french ? "Page indisponible" : "Could not open request page", french ? "Vérifiez votre connexion puis réessayez." : "Check your connection and try again.")); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{french ? "Demande de suppression sur le Web" : "Web data deletion request"}</Text></Pressable>}<Pressable accessibilityRole="button" onPress={() => void requestDeletion()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{french ? "Demander la suppression des données" : "Request data deletion"}</Text></Pressable><Text style={styles.emptyBody}>{french ? "L’établissement peut devoir autoriser la suppression des dossiers scolaires. La déconnexion ou la désinstallation ne supprime pas les dossiers du serveur." : "The school may need to authorize deletion of school records. Signing out or uninstalling does not delete server-side records."}</Text>{supportEmail && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(`mailto:${supportEmail}`).catch(() => Alert.alert(french ? "E-mail indisponible" : "Could not open email", `${french ? "Contactez" : "Contact"} ${supportEmail}.`)); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{french ? "Contacter l’assistance" : "Contact support"} · {supportEmail}</Text></Pressable>}</View>;
}

async function loadMobilePage(tab: string, query: string, page: number, peopleView: "students" | "staff", context: { sectionId?: string; classId?: string; academicYearId?: string } = {}, signal?: AbortSignal) {
  const route = tab === "people" ? peopleView : tab === "students" ? "students" : tab === "classes" || tab === "academics" ? "classes" : tab === "results" ? "results" : "assignments";
  const session = await readSession();
  if (!session) throw new Error("Session ended");
  const queryString = new URLSearchParams({ page: String(page), pageSize: "20" });
  if ((tab === "students" || tab === "people") && query.trim()) queryString.set("query", query.trim());
  if (context.sectionId) queryString.set("sectionId", context.sectionId);
  if (context.classId) queryString.set("classId", context.classId);
  if (context.academicYearId) queryString.set("academicYearId", context.academicYearId);
  const { response } = await authenticatedFetch(`/v1/mobile/${route}?${queryString.toString()}`, session, { signal });
  if (!response.ok) throw new Error("Could not load school records");
  const body = await response.json() as { data: MobileRow[]; pagination: { page: number; totalPages: number } };
  return { data: body.data, pagination: body.pagination };
}

type MobileFeePayment = { id: string; amount: number; payerName: string | null; recordedByName: string | null; method: string; createdAt: string; status: string };
type MobileFeeAccount = { id: string; studentName: string; matricule: string; className: string | null; academicYear: string; amountDue: number; amountPaid: number; balance: number; currency: string; payments: MobileFeePayment[] };
function MobileFeeLedger({ role, tenantSlug }: { role: string; tenantSlug: string | null }) {
  const queryClient = useQueryClient();
  const [payer, setPayer] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [paymentConfirmation, setPaymentConfirmation] = useState<{ account: MobileFeeAccount; receivedAmount: number; payerName: string } | null>(null);
  const canRecord = role === "SCHOOL_ADMIN" || role === "BURSAR";
  const accountsQuery = useQuery({ queryKey: ["mobile-fee-accounts", tenantSlug, role], queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/school-workspace/fees", session, { signal }); const result = await response.json().catch(() => ({})) as { data?: MobileFeeAccount[]; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load fee accounts."); return result.data; }, staleTime: 15_000, retry: 1 });
  const accounts = accountsQuery.data ?? [];
  const paymentMutation = useMutation({
    mutationFn: async ({ account, receivedAmount, payerName }: { account: MobileFeeAccount; receivedAmount: number; payerName: string }) => {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch(`/v1/school-workspace/fees/accounts/${account.id}/payments`, session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount: receivedAmount, payerName, method: "CASH" }) });
      const result = await response.json().catch(() => ({})) as { data?: { receiptNumber: string }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not record payment.");
      return result.data.receiptNumber;
    },
    onSuccess: async (receiptNumber, variables) => {
      setNotice(`Payment recorded · receipt ${receiptNumber}`);
      setError("");
      setAmount((current) => ({ ...current, [variables.account.id]: "" }));
      setPayer((current) => ({ ...current, [variables.account.id]: "" }));
      await queryClient.invalidateQueries({ queryKey: ["mobile-fee-accounts", tenantSlug, role] });
    },
    onError: (caught) => setError(caught instanceof Error ? caught.message : "Could not record payment."),
  });
  async function record(account: MobileFeeAccount) {
    setError(""); setNotice("");
    setPaymentConfirmation({ account, receivedAmount: Number(amount[account.id]), payerName: payer[account.id]?.trim() ?? "" });
  }
  const busyAccountId = paymentMutation.isPending ? paymentMutation.variables?.account.id : undefined;
  const due = accounts.reduce((sum, account) => sum + account.amountDue, 0);
  const paid = accounts.reduce((sum, account) => sum + account.amountPaid, 0);
  const outstanding = accounts.reduce((sum, account) => sum + account.balance, 0);
  return <><View style={{ gap: 12 }}>
    <View style={styles.profileCard}><Text style={styles.infoEyebrow}>SCHOOL FEE RECORDS</Text><Text style={styles.profileSectionTitle}>Due {due.toLocaleString()} XAF</Text><Text style={styles.recordMeta}>Recorded payments {paid.toLocaleString()} XAF · Outstanding {outstanding.toLocaleString()} XAF</Text><Text style={styles.recordMeta}>Record payments received by the school. This does not process money.</Text><Pressable accessibilityRole="button" onPress={() => void accountsQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable></View>
    {error || accountsQuery.isError ? <View style={styles.listState}><Text accessibilityRole="alert" style={styles.errorText}>{error || accountsQuery.error?.message || "Could not load fee accounts."}</Text><Pressable accessibilityRole="button" onPress={() => void accountsQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : null}
    {notice ? <Text accessibilityRole="status" style={styles.recordMeta}>{notice}</Text> : null}
    {accountsQuery.isPending && !accountsQuery.data ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading fee accounts" /> : accountsQuery.isError && !accountsQuery.data ? <View style={styles.listState}><Text style={styles.emptyTitle}>Could not load fee accounts</Text><Text style={styles.emptyBody}>Check your connection and retry.</Text><Pressable accessibilityRole="button" onPress={() => void accountsQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : accounts.length === 0 ? <View style={styles.listState}><Text style={styles.emptyTitle}>No fee accounts yet</Text><Text style={styles.emptyBody}>Fee balances configured by the school will appear here.</Text></View> : accounts.map((account) => <View key={account.id} style={styles.profileCard}><Text style={styles.recordTitle}>{account.studentName} · {account.matricule}</Text><Text style={styles.recordMeta}>{account.className ?? "No active class"} · {account.academicYear}</Text><Text style={styles.profileSectionTitle}>Balance {account.balance.toLocaleString()} {account.currency}</Text><Text style={styles.recordMeta}>Due {account.amountDue.toLocaleString()} · Paid {account.amountPaid.toLocaleString()} {account.currency}</Text>{canRecord && account.balance > 0 ? <View style={{ gap: 8, marginTop: 10 }}><TextInput accessibilityLabel="Payment amount" keyboardType="decimal-pad" placeholder="Amount received" value={amount[account.id] ?? ""} onChangeText={(value) => setAmount((current) => ({ ...current, [account.id]: value }))} style={styles.searchInput} /><TextInput accessibilityLabel="Who paid" placeholder="Paid by (person or household)" value={payer[account.id] ?? ""} onChangeText={(value) => setPayer((current) => ({ ...current, [account.id]: value }))} style={styles.searchInput} /><Pressable accessibilityRole="button" accessibilityState={{ disabled: paymentMutation.isPending || Number(amount[account.id]) <= 0 || (payer[account.id] ?? "").trim().length < 2, busy: busyAccountId === account.id }} disabled={paymentMutation.isPending || Number(amount[account.id]) <= 0 || (payer[account.id] ?? "").trim().length < 2} onPress={() => void record(account)} style={styles.markSaveButton}><Text style={styles.markSaveText}>{busyAccountId === account.id ? "Saving…" : "Record cash payment"}</Text></Pressable></View> : null}{account.payments.length === 0 ? <Text style={styles.emptyBody}>No payments recorded yet.</Text> : account.payments.map((payment) => <View key={payment.id} style={styles.updateRow}><Text style={styles.taskTitle}>{payment.amount.toLocaleString()} {account.currency} · {payment.status}</Text><Text style={styles.recordMeta}>Paid by {payment.payerName ?? "Payer not recorded"} · recorded by {payment.recordedByName ?? "Former or unavailable staff"}</Text><Text style={styles.recordMeta}>{new Date(payment.createdAt).toLocaleString()}</Text></View>)}</View>)}
  </View><ConfirmSheet visible={paymentConfirmation !== null} title="Confirm cash payment?" description={paymentConfirmation ? `Record ${paymentConfirmation.receivedAmount.toLocaleString()} ${paymentConfirmation.account.currency} for ${paymentConfirmation.account.studentName}, paid by ${paymentConfirmation.payerName}.` : "Confirm this cash payment."} cancelLabel="Go back" confirmLabel="Record payment" onCancel={() => setPaymentConfirmation(null)} onConfirm={() => { const payment = paymentConfirmation; setPaymentConfirmation(null); if (payment) paymentMutation.mutate(payment); }} /></>;
}

type RosterStudent = { enrollmentId: string; studentId: string; matricule: string; fullName: string; score: number | null; competencyCode?: string | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; version: number };
type AssessmentRoster = { assessment: { id: string; maxMark: number; className: string; subjectName: string; periodName: string; academicYear: string; assessmentMode: "NUMERIC" | "COMPETENCY" | "MIXED"; policyVersion: number | null; gradingPolicy: { competencyLevels?: { code: string; label: string; rank: number; percentValue?: number }[] } | null }; locked: boolean; students: RosterStudent[] };

type ResultOptions = { sections: { id: string; name: string }[]; classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[]; periods: { id: string; name: string; academicYear: { name: string } }[] };
type AcademicSectionsSummaryData = { academicSetupReviewRequired: boolean; sections: { id: string; name: string; educationLevel: string; subsystem: string; configurationReviewed: boolean }[]; pendingBackfill: { id: string; targetType: string }[] };
function AcademicSectionsSummary({ tenantSlug }: { tenantSlug: string | null }) {
  const query = useQuery({ queryKey: ["mobile-academic-sections", tenantSlug], enabled: Boolean(tenantSlug), queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/academic/sections", session, { signal }); const result = await response.json() as { data?: AcademicSectionsSummaryData; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load academic sections."); return result.data; }, staleTime: 60_000, retry: 1 });
  const data = query.data;
  async function openWeb() {
    const base = process.env.EXPO_PUBLIC_SCHOOL_WEB_URL ?? "http://localhost:3000";
    const slug = tenantSlug ?? "";
    await Linking.openURL(base + "/s/" + encodeURIComponent(slug) + "/dashboard?view=Academic%20setup");
  }
  return <View style={styles.profileCard}><Text style={styles.recordTitle}>Academic sections</Text><Text style={styles.recordMeta}>Primary and secondary curricula are managed within this institution.</Text>{query.isPending ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading academic sections" /> : query.isError ? <View><Text accessibilityRole="alert" style={styles.errorText}>{query.error.message}</Text><Pressable accessibilityRole="button" onPress={() => void query.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : data && <><Text style={styles.recordMeta}>{data.sections.length} active sections · {data.pendingBackfill.length} legacy records awaiting review</Text>{data.academicSetupReviewRequired && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Some academic records need explicit section mapping before they can be used in official result runs.</Text></View>}{data.sections.map((section) => <View key={section.id} style={styles.updateRow}><Text style={styles.taskTitle}>{section.name}</Text><Text style={styles.recordMeta}>{section.educationLevel} · {section.subsystem} · {section.configurationReviewed ? "Configuration reviewed" : "Configuration review needed"}</Text></View>)}</>}<Pressable accessibilityRole="button" onPress={() => void openWeb()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Manage academic setup on web</Text></Pressable></View>;
}

type StudentCreateOptions = { classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[] };
function StudentCreator({ onCreated }: { onCreated: () => void }) {
  const optionsQuery = useQuery({ queryKey: ["mobile-student-options"], queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/results/options", session, { signal }); const result = await response.json() as { data?: StudentCreateOptions; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load classes and academic years."); return result.data; } });
  const options = optionsQuery.data ?? { classes: [], academicYears: [] };
  const queryClient = useQueryClient();
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [matricule, setMatricule] = useState("");
  const [classId, setClassId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [previousSchool, setPreviousSchool] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [needsTransport, setNeedsTransport] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const selectedClass = options.classes.find((item) => item.id === classId);
  const availableYears = options.academicYears.filter((item) => item.sectionId === selectedClass?.sectionId);
  useEffect(() => {
    if (!classId && options.classes.length) setClassId(options.classes[0]?.id ?? "");
    if (!availableYears.some((item) => item.id === academicYearId)) {
      setAcademicYearId(availableYears.find((item) => item.active)?.id ?? availableYears[0]?.id ?? "");
    }
  }, [options, classId, academicYearId, availableYears]);
  const createMutation = useMutation({ mutationFn: async () => {
    if (!givenName.trim() || !familyName.trim() || !classId || !academicYearId) throw new Error("Enter the learner’s name and choose a class and academic year.");
    const session = await readSession(); if (!session) throw new Error("Sign in again to continue.");
    const sectionId = options.classes.find((item) => item.id === classId)?.sectionId;
    if (!sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId) throw new Error("Choose a class and academic year in the same reviewed section.");
    const { response } = await authenticatedFetch("/v1/mobile/students", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ givenName: givenName.trim(), familyName: familyName.trim(), ...(matricule.trim() ? { matricule: matricule.trim() } : {}), classId, academicYearId, sectionId, customFields: { ...(previousSchool.trim() ? { previousSchool: previousSchool.trim() } : {}), ...(birthDate ? { birthDate } : {}), needsTransport } }) });
    const result = await response.json().catch(() => null) as { data?: { matricule: string }; message?: string } | null;
    if (!response.ok || !result?.data) throw new Error(result?.message ?? "Could not create the student record."); return result.data;
  }, onSuccess: (data) => { setGivenName(""); setFamilyName(""); setMatricule(""); setExpanded(false); setError(""); Alert.alert("Student added", "Matricule: " + data.matricule); onCreated(); void queryClient.invalidateQueries({ queryKey: ["mobile-student-options"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Could not create the student record.") });
  return <View style={styles.profileCard}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close student form" : "Add student"}</Text></Pressable>{expanded && <View style={{ gap: 9 }}><TextInput value={givenName} onChangeText={setGivenName} placeholder="Given name" accessibilityLabel="Student given name" style={styles.searchInput} /><TextInput value={familyName} onChangeText={setFamilyName} placeholder="Family name" accessibilityLabel="Student family name" style={styles.searchInput} /><TextInput value={matricule} onChangeText={setMatricule} placeholder="Matricule (leave blank to generate)" accessibilityLabel="Optional student matricule" autoCapitalize="characters" style={styles.searchInput} /><TextInput value={previousSchool} onChangeText={setPreviousSchool} placeholder="Previous school (optional)" accessibilityLabel="Previous school" style={styles.searchInput} /><TextInput value={birthDate} onChangeText={setBirthDate} placeholder="Birth date YYYY-MM-DD" accessibilityLabel="Birth date" style={styles.searchInput} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: needsTransport }} onPress={() => setNeedsTransport((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{needsTransport ? "✓ Transport needed" : "Transport needed? No"}</Text></Pressable><Text style={styles.familyPickerLabel}>Class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Academic year</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{availableYears.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: academicYearId === item.id }} onPress={() => setAcademicYearId(item.id)} style={[styles.childChip, academicYearId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, academicYearId === item.id && styles.childChipTextActive]}>{item.name}{item.active ? " · Active" : ""}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" accessibilityState={{ disabled: createMutation.isPending, busy: createMutation.isPending }} disabled={createMutation.isPending || optionsQuery.isPending || options.classes.length === 0 || availableYears.length === 0} onPress={() => { setError(""); void createMutation.mutateAsync(); }} style={styles.markSaveButton}><Text style={styles.markSaveText}>{createMutation.isPending ? "Saving…" : "Save student"}</Text></Pressable>{(error || optionsQuery.isError) ? <Text accessibilityRole="alert" style={styles.errorText}>{error || "Class options could not be loaded. Reopen this form to retry."}</Text> : null}</View>}</View>;
}

function StaffCreator({ onCreated }: { onCreated: () => void }) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"TEACHER" | "EXAM_OFFICER" | "BURSAR">("TEACHER");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const createMutation = useMutation({ mutationFn: async () => {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/mobile/staff/invite", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fullName, email, role }) });
      const result = await response.json() as { temporaryPassword?: string; message?: string };
      if (!response.ok || !result.temporaryPassword) throw new Error(result.message ?? "Could not create staff account.");
      return result.temporaryPassword;
    }, onSuccess: (temporaryPassword) => { setNotice("Temporary password (copy now): " + temporaryPassword); setError(""); setFullName(""); setEmail(""); setExpanded(false); onCreated(); void queryClient.invalidateQueries({ queryKey: ["mobile-records"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Could not create staff account.") });
  const busy = createMutation.isPending;
  function create() { setError(""); setNotice(""); createMutation.mutate(); }
  return <View style={styles.profileCard}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close staff form" : "Add staff"}</Text></Pressable>{expanded && <View style={{ gap: 9 }}><TextInput value={fullName} onChangeText={setFullName} placeholder="Full name" accessibilityLabel="Staff full name" style={styles.searchInput} /><TextInput value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Staff email" keyboardType="email-address" autoCapitalize="none" style={styles.searchInput} /><Text style={styles.familyPickerLabel}>Role: {role.replaceAll("_", " ")}</Text><View style={styles.peopleSwitch}>{(["TEACHER", "EXAM_OFFICER", "BURSAR"] as const).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: role === item }} onPress={() => setRole(item)} style={[styles.peopleSwitchButton, role === item && styles.peopleSwitchButtonActive]}><Text style={[styles.peopleSwitchText, role === item && styles.peopleSwitchTextActive]}>{item === "EXAM_OFFICER" ? "Exam officer" : item === "BURSAR" ? "Bursar" : "Teacher"}</Text></Pressable>)}</View><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy || !fullName.trim() || !email.trim()} onPress={create} style={styles.markSaveButton}><Text style={styles.markSaveText}>{busy ? "Creating…" : "Create staff account"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>}{notice ? <Text style={styles.recordMeta}>{notice}</Text> : null}</View>;
}

function StaffStatusAction({ staffId, status, onChanged }: { staffId: string; status: string; onChanged: () => void }) {
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const mutation = useMutation({ mutationFn: async () => {
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const { response } = await authenticatedFetch(`/v1/mobile/staff/${staffId}/status`, session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: next }) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "Staff access could not be updated.");
    }, onSuccess: () => { setError(""); onChanged(); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Staff access could not be updated.") });
  return <View style={{ gap: 6, marginTop: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ disabled: mutation.isPending, busy: mutation.isPending }} disabled={mutation.isPending} onPress={() => setConfirmOpen(true)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{mutation.isPending ? "Updating…" : status === "ACTIVE" ? "Deactivate staff" : "Reactivate staff"}</Text></Pressable><ConfirmSheet visible={confirmOpen} title={status === "ACTIVE" ? "Deactivate staff?" : "Reactivate staff?"} description={status === "ACTIVE" ? "This staff member will lose access to the school workspace." : "This staff member will regain access to the school workspace."} cancelLabel="Cancel" confirmLabel={status === "ACTIVE" ? "Deactivate" : "Reactivate"} destructive={status === "ACTIVE"} onCancel={() => setConfirmOpen(false)} onConfirm={() => { setConfirmOpen(false); setError(""); mutation.mutate(); }} />{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>;
}

function StudentLifecycleActions({ student, onChanged }: { student: MobileRow; onChanged: () => void }) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [givenName, setGivenName] = useState(student.fullName?.split(" ")[0] ?? "");
  const [familyName, setFamilyName] = useState(student.fullName?.split(" ").slice(1).join(" ") ?? "");
  const [previousSchool, setPreviousSchool] = useState(student.customFields?.previousSchool ?? "");
  const [birthDate, setBirthDate] = useState(student.customFields?.birthDate ?? "");
  const [needsTransport, setNeedsTransport] = useState(student.customFields?.needsTransport ?? false);
  const optionsQuery = useQuery({ queryKey: ["mobile-student-options"], queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/results/options", session, { signal }); const result = await response.json() as { data?: StudentCreateOptions; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load classes and academic years."); return result.data; } });
  const options = optionsQuery.data ?? { classes: [], academicYears: [] };
  const [classId, setClassId] = useState(student.classId ?? "");
  const [academicYearId, setAcademicYearId] = useState(student.academicYearId ?? "");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<{ title: string; label: string; action: "ARCHIVE" | "GRADUATE" | "REPEAT" | "TRANSFER"; destructive?: boolean } | null>(null);
  async function post(path: string, body: unknown, fallback: string) { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch(path, session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message ?? fallback); }
  const profileMutation = useMutation({ mutationFn: async () => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch(`/v1/mobile/students/${student.id}`, session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ givenName, familyName, customFields: { ...(previousSchool.trim() ? { previousSchool: previousSchool.trim() } : {}), ...(birthDate ? { birthDate } : {}), needsTransport } }) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message ?? "Student profile could not be updated."); }, onSuccess: () => { setError(""); onChanged(); void queryClient.invalidateQueries({ queryKey: ["mobile-records"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Student profile could not be updated.") });
  const transferMutation = useMutation({ mutationFn: async () => { const sectionId = options.classes.find((item) => item.id === classId)?.sectionId; if (!student.enrollmentId || !sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId) throw new Error("Choose a class and year in the same reviewed section."); await post(`/v1/mobile/students/${student.id}/transfer`, { enrollmentId: student.enrollmentId, sectionId, classId, academicYearId }, "Student enrollment could not be transferred."); }, onSuccess: () => { setError(""); onChanged(); void queryClient.invalidateQueries({ queryKey: ["mobile-records"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Student enrollment could not be transferred.") });
  const lifecycleMutation = useMutation({ mutationFn: async (action: "ARCHIVE" | "GRADUATE" | "REPEAT") => { const sectionId = options.classes.find((item) => item.id === classId)?.sectionId; if (!student.enrollmentId || (action === "REPEAT" && (!sectionId || options.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId))) throw new Error("Choose an active enrollment and a class and year in the same section to repeat."); const body = action === "REPEAT" ? { action, enrollmentId: student.enrollmentId, sectionId, classId, academicYearId } : { action, enrollmentId: student.enrollmentId }; await post(`/v1/mobile/students/${student.id}/lifecycle`, body, "Student lifecycle action could not be completed."); }, onSuccess: () => { setError(""); onChanged(); void queryClient.invalidateQueries({ queryKey: ["mobile-records"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Student lifecycle action could not be completed.") });
  const busy = profileMutation.isPending || transferMutation.isPending || lifecycleMutation.isPending;
  function confirmLifecycle(action: "ARCHIVE" | "GRADUATE" | "REPEAT") { const label = action === "ARCHIVE" ? "Archive student" : action === "GRADUATE" ? "Graduate student" : "Repeat enrollment"; setConfirmation({ title: `${label}?`, label, action, destructive: action === "ARCHIVE" }); }
  function confirmTransfer() { setConfirmation({ title: "Transfer enrollment?", label: "Transfer", action: "TRANSFER" }); }
  return <View style={{ gap: 7, marginTop: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{expanded ? "Close student actions" : "Edit or transfer"}</Text></Pressable>{expanded && <View style={{ gap: 8 }}><TextInput value={givenName} onChangeText={setGivenName} placeholder="Given name" accessibilityLabel="Student given name" style={styles.searchInput} /><TextInput value={familyName} onChangeText={setFamilyName} placeholder="Family name" accessibilityLabel="Student family name" style={styles.searchInput} /><TextInput value={previousSchool} onChangeText={setPreviousSchool} placeholder="Previous school" accessibilityLabel="Previous school" style={styles.searchInput} /><TextInput value={birthDate} onChangeText={setBirthDate} placeholder="Birth date YYYY-MM-DD" accessibilityLabel="Birth date" style={styles.searchInput} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: needsTransport }} onPress={() => setNeedsTransport((value) => !value)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{needsTransport ? "✓ Transport needed" : "Transport needed? No"}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy: profileMutation.isPending }} disabled={busy} onPress={() => { setError(""); profileMutation.mutate(); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{profileMutation.isPending ? "Saving…" : "Save profile"}</Text></Pressable><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}><Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmLifecycle("REPEAT")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{lifecycleMutation.isPending && lifecycleMutation.variables === "REPEAT" ? "Repeating…" : "Repeat enrollment"}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmLifecycle("GRADUATE")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{lifecycleMutation.isPending && lifecycleMutation.variables === "GRADUATE" ? "Graduating…" : "Graduate"}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmLifecycle("ARCHIVE")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{lifecycleMutation.isPending && lifecycleMutation.variables === "ARCHIVE" ? "Archiving…" : "Archive student"}</Text></Pressable></View>{optionsQuery.isPending ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading class options" /> : optionsQuery.isError ? <View><Text accessibilityRole="alert" style={styles.errorText}>{optionsQuery.error.message}</Text><Pressable accessibilityRole="button" onPress={() => void optionsQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry class options</Text></Pressable></View> : <><Text style={styles.familyPickerLabel}>Transfer class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Academic year</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.academicYears.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: academicYearId === item.id }} onPress={() => setAcademicYearId(item.id)} style={[styles.childChip, academicYearId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, academicYearId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView></>}<Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || optionsQuery.isPending || optionsQuery.isError, busy: transferMutation.isPending }} disabled={busy || optionsQuery.isPending || optionsQuery.isError} onPress={confirmTransfer} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{transferMutation.isPending ? "Transferring…" : "Transfer enrollment"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>}<ConfirmSheet visible={Boolean(confirmation)} title={confirmation?.title ?? "Confirm change"} description={confirmation?.action === "TRANSFER" ? `Move ${student.fullName ?? "this student"} to the selected class and academic year?` : `Confirm this enrollment change for ${student.fullName ?? "this student"}.`} cancelLabel="Cancel" confirmLabel={confirmation?.label ?? "Confirm"} destructive={confirmation?.destructive} onCancel={() => setConfirmation(null)} onConfirm={() => { const action = confirmation?.action; setConfirmation(null); setError(""); if (action === "TRANSFER") transferMutation.mutate(); else if (action) lifecycleMutation.mutate(action); }} /></View>;
}

function ResultRunCreator({ onCreated }: { onCreated: () => void }) {
  const queryClient = useQueryClient();
  const optionsQuery = useQuery({ queryKey: ["mobile-result-options"], queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch("/v1/results/options", session, { signal }); const result = await response.json() as { data?: ResultOptions; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load result setup."); return result.data; } });
  const options = optionsQuery.data ?? { sections: [], classes: [], academicYears: [], periods: [] };
  const [classId, setClassId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (!classId && options.classes.length) setClassId(options.classes[0]?.id ?? ""); if (!periodId && options.periods.length) setPeriodId(options.periods[0]?.id ?? ""); }, [options, classId, periodId]);
  const createMutation = useMutation({ mutationFn: async () => {
      if (!classId || !periodId) throw new Error("Choose a class and period.");
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch("/v1/results/runs", session, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ classId, periodId }) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "Could not open the result run.");
    }, onSuccess: () => { setError(""); onCreated(); void queryClient.invalidateQueries({ queryKey: ["mobile-result-options"] }); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "Could not open the result run.") });
  const busy = createMutation.isPending;
  function create() { setError(""); createMutation.mutate(); }
  return <View style={styles.profileCard}><Text style={styles.recordTitle}>Start a result run</Text><Text style={styles.recordMeta}>Choose a class and period that already have configured assessments.</Text>{optionsQuery.isPending ? <ActivityIndicator color={colors.forest} accessibilityLabel="Loading result setup" /> : <><Text style={styles.familyPickerLabel}>Class</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.classes.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: classId === item.id }} onPress={() => setClassId(item.id)} style={[styles.childChip, classId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.name}</Text></Pressable>)}</ScrollView><Text style={styles.familyPickerLabel}>Period</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChips}>{options.periods.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: periodId === item.id }} onPress={() => setPeriodId(item.id)} style={[styles.childChip, periodId === item.id && styles.childChipActive]}><Text style={[styles.childChipText, classId === item.id && styles.childChipTextActive]}>{item.academicYear.name} · {item.name}</Text></Pressable>)}</ScrollView></>}{optionsQuery.isError && <Text accessibilityRole="alert" style={styles.errorText}>{optionsQuery.error.message}<Pressable accessibilityRole="button" onPress={() => void optionsQuery.refetch()}><Text style={styles.secondaryButtonText}> Retry</Text></Pressable></Text>}<Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || optionsQuery.isPending || !classId || !periodId, busy }} disabled={busy || optionsQuery.isPending || !classId || !periodId} onPress={create} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy ? "Opening…" : "Open result run"}</Text></Pressable>{error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}</View>;
}

function ResultRunActions({ runId, status, role, onRefresh }: { runId: string; status: string; role: string; onRefresh: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirmationAction, setConfirmationAction] = useState<string | null>(null);
  const actions: { label: string; action: string }[] = [];
  if (["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(role) && ["DRAFT", "RETURNED", "REOPENED"].includes(status)) actions.push({ label: "Submit for review", action: "submit" });
  if (role === "EXAM_OFFICER" && status === "SUBMITTED") actions.push({ label: "Recommend approval", action: "review" });
  if (role === "EXAM_OFFICER" && ["SUBMITTED", "REVIEWED"].includes(status)) actions.push({ label: "Return for correction", action: "return" });
  if (["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && ["SUBMITTED", "REVIEWED"].includes(status)) actions.push({ label: "Approve result", action: "approve" });
  if (["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && status === "APPROVED") actions.push({ label: "Publish result", action: "publish" });
  const canReopen = ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && ["APPROVED", "PUBLISHED"].includes(status);
  const actionMutation = useMutation({ mutationFn: async (action: string) => {
      if (["reopen", "return"].includes(action) && reason.trim().length < 5) throw new Error("Enter a reason with at least five characters.");
      const session = await readSession();
      if (!session) throw new Error("Sign in again to continue.");
      const { response } = await authenticatedFetch(`/v1/results/${runId}/${action}`, session, { method: "POST", headers: { "content-type": "application/json" }, ...(["reopen", "return"].includes(action) ? { body: JSON.stringify({ reason: reason.trim() }) } : {}) });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "The result action could not be completed.");
      return action;
    }, onSuccess: () => { setReason(""); setError(""); onRefresh(); }, onError: (caught) => setError(caught instanceof Error ? caught.message : "The result action could not be completed.") });
  const busy = actionMutation.isPending;
  function perform(action: string) {
    if (["reopen", "return"].includes(action) && reason.trim().length < 5) { setError("Enter a reason with at least five characters."); return; }
    const label = actions.find((item) => item.action === action)?.label ?? (action === "reopen" ? "Reopen result" : action === "return" ? "Return for correction" : action);
    setConfirmationAction(action);
  }
  const [actionsOpen, setActionsOpen] = useState(false);
  return <View style={{ gap: 8, marginTop: 10 }}>
    {(actions.length > 0 || canReopen) && <><Pressable accessibilityRole="button" accessibilityState={{ expanded: actionsOpen }} onPress={() => setActionsOpen((value) => !value)} style={styles.moreActionsButton}><Text style={styles.moreActionsText}>{actionsOpen ? "Close actions" : "More actions"}</Text><Text style={styles.moreActionsChevron}>{actionsOpen ? "⌃" : "⌄"}</Text></Pressable>{actionsOpen && <View style={styles.actionsPanel}>
      {actions.map((item) => <Pressable key={item.action} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void perform(item.action)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{busy ? "Working…" : item.label}</Text></Pressable>)}
      {(canReopen || (role === "EXAM_OFFICER" && ["SUBMITTED", "REVIEWED"].includes(status))) && <><TextInput value={reason} onChangeText={setReason} placeholder={canReopen ? "Reason for reopening" : "Reason for return"} accessibilityLabel={canReopen ? "Reason for reopening result" : "Reason for returning result"} style={styles.searchInput} />{canReopen && <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void perform("reopen")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Reopen result</Text></Pressable>}</>}
      {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    </View>}</>}
    <ConfirmSheet visible={confirmationAction !== null} title={`${actions.find((item) => item.action === confirmationAction)?.label ?? (confirmationAction === "reopen" ? "Reopen result" : "Return for correction")}?`} description="Confirm this result workflow change. The school record will be updated." cancelLabel="Cancel" confirmLabel={actions.find((item) => item.action === confirmationAction)?.label ?? (confirmationAction === "reopen" ? "Reopen result" : "Return for correction")} destructive={confirmationAction === "reopen" || confirmationAction === "return"} onCancel={() => setConfirmationAction(null)} onConfirm={() => { const action = confirmationAction; setConfirmationAction(null); if (action) { setError(""); actionMutation.mutate(action); } }} />
  </View>;
}

function AssessmentEntry({ assessmentId, tenantId, actorId, onBack }: { assessmentId: string; tenantId: string; actorId: string; onBack: () => void }) {
  const { width: viewportWidth } = useWindowDimensions();
  const compact = viewportWidth < 380;
  const queryClient = useQueryClient();
  const [roster, setRoster] = useState<AssessmentRoster | null>(null);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [competencyDrafts, setCompetencyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, RosterStudent["status"]>>({});
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<MarkDraft[]>([]);
  const [dismissDraftsOpen, setDismissDraftsOpen] = useState(false);
  useEffect(() => { if (tenantId && actorId) void pendingMarkDrafts(tenantId, actorId).then(setDrafts).catch(() => undefined); }, [tenantId, actorId]);
  const rosterQuery = useQuery({ queryKey: ["mobile-assessment-roster", tenantId, assessmentId], enabled: Boolean(tenantId && assessmentId), queryFn: async ({ signal }) => { const session = await readSession(); if (!session) throw new Error("Sign in again to continue."); const { response } = await authenticatedFetch(`/v1/mobile/assessments/${assessmentId}/roster`, session, { signal }); if (!response.ok) throw new Error("The assigned roster could not be loaded."); const result = await response.json() as { data: AssessmentRoster }; return result.data; }, staleTime: 15_000, retry: 1 });
  useEffect(() => {
    if (!rosterQuery.data || roster) return;
    setRoster(rosterQuery.data);
    setScoreDrafts(Object.fromEntries(rosterQuery.data.students.map((student) => [student.enrollmentId, student.score === null ? "" : String(student.score)])));
    setCompetencyDrafts(Object.fromEntries(rosterQuery.data.students.map((student) => [student.enrollmentId, student.competencyCode ?? ""])));
    setStatusDrafts(Object.fromEntries(rosterQuery.data.students.map((student) => [student.enrollmentId, student.status])));
  }, [rosterQuery.data, roster]);

  const saveMutation = useMutation({ mutationFn: async (student: RosterStudent) => {
    const competencyCode = competencyDrafts[student.enrollmentId] || null;
    const rawScore = scoreDrafts[student.enrollmentId]?.trim() ?? "";
    const score = competencyCode ? null : rawScore ? Number(rawScore) : null;
    if (roster?.assessment.assessmentMode === "COMPETENCY" && !competencyCode) throw new Error("Choose a competency level before saving.");
    if (rawScore && (!Number.isFinite(score) || score! < 0 || score! > (roster?.assessment.maxMark ?? 20))) {
      throw new Error(`Enter a score from 0 to ${roster?.assessment.maxMark ?? 20}.`);
    }
    const session = await readSession(); if (!session) throw new Error("Sign in again to continue.");
    const nextStatus = score !== null || competencyCode ? "SCORED" : statusDrafts[student.enrollmentId] ?? "MISSING";
    let response: Response;
    try { ({ response } = await authenticatedFetch("/v1/mobile/marks", session, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ assessmentId, enrollmentId: student.enrollmentId, score: nextStatus === "SCORED" ? score : null, competencyCode: nextStatus === "SCORED" ? competencyCode : null, status: nextStatus, expectedVersion: student.version }) })); }
    catch { if (!tenantId || !actorId) throw new Error("Offline drafts are unavailable until the school session is refreshed."); const draft = await enqueueMarkDraft(tenantId, actorId, { assessmentId, enrollmentId: student.enrollmentId, score: nextStatus === "SCORED" && !competencyCode ? score : null, competencyCode: nextStatus === "SCORED" ? competencyCode : null, status: nextStatus, expectedVersion: student.version }); return { kind: "queued" as const, draft, enrollmentId: student.enrollmentId }; }
    const result = await response.json().catch(() => null) as { data?: { score: number | null; competencyCode: string | null; status: RosterStudent["status"]; version: number }; message?: string } | null;
    if (!response.ok || !result?.data) throw new Error(result?.message ?? "The mark was not saved. Refresh and review the mark before retrying.");
    return { kind: "saved" as const, data: result.data, enrollmentId: student.enrollmentId };
  }, onSuccess: (result) => {
    setError("");
    if (result.kind === "queued") { setDrafts((current) => [...current, result.draft]); setRoster((current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === result.enrollmentId ? { ...item, score: result.draft.value.score, competencyCode: result.draft.value.competencyCode ?? null, status: result.draft.value.status } : item) } : current); setStatusDrafts((current) => ({ ...current, [result.enrollmentId]: result.draft.value.status })); return; }
    queryClient.setQueryData<AssessmentRoster>(["mobile-assessment-roster", tenantId, assessmentId], (current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === result.enrollmentId ? { ...item, ...result.data } : item) } : current);
    setRoster((current) => current ? { ...current, students: current.students.map((item) => item.enrollmentId === result.enrollmentId ? { ...item, ...result.data } : item) } : current);
    setStatusDrafts((current) => ({ ...current, [result.enrollmentId]: result.data.status }));
    Alert.alert("Mark saved", "The school record was updated.");
  }, onError: (caught) => setError(caught instanceof Error ? caught.message : "The mark was not saved.") });

  const syncMutation = useMutation({ mutationFn: async () => {
    const session = await readSession();
    if (!session) throw new Error("Sign in again to sync saved marks.");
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
      const nextDrafts = await pendingMarkDrafts(tenantId, actorId);
      const { response } = await authenticatedFetch(`/v1/mobile/assessments/${assessmentId}/roster`, session);
      if (!response.ok) throw new Error("Saved marks synced, but the roster refresh failed. Retry to reload current marks.");
      const result = await response.json() as { data: AssessmentRoster };
      return { drafts: nextDrafts, roster: result.data };
    } catch (caught) {
      const queued = (await pendingMarkDrafts(tenantId, actorId)).filter((draft) => draft.state === "queued" && draft.value.assessmentId === assessmentId);
      await Promise.all(queued.map((draft) => recordMarkDraftAttempt(draft.id, "queued", caught instanceof Error ? caught.message : "Network unavailable. Draft remains queued for retry.")));
      throw caught;
    }
  }, onSuccess: (result) => { setError(""); setDrafts(result.drafts); queryClient.setQueryData(["mobile-assessment-roster", tenantId, assessmentId], result.roster); setRoster(result.roster); setScoreDrafts(Object.fromEntries(result.roster.students.map((item) => [item.enrollmentId, item.score === null ? "" : String(item.score)]))); setCompetencyDrafts(Object.fromEntries(result.roster.students.map((item) => [item.enrollmentId, item.competencyCode ?? ""]))); setStatusDrafts(Object.fromEntries(result.roster.students.map((item) => [item.enrollmentId, item.status]))); }, onError: async (caught) => { setDrafts(await pendingMarkDrafts(tenantId, actorId)); setError(caught instanceof Error ? caught.message : "Saved marks could not be synchronized. Drafts remain queued."); } });
  const syncing = syncMutation.isPending;

  if (!roster) return <View style={styles.rosterState}>{rosterQuery.isError ? <><Text accessibilityRole="alert" style={styles.errorText}>{rosterQuery.error.message}</Text><Text style={styles.emptyBody}>Check your connection. Saved mark drafts remain on this device.</Text><Pressable accessibilityRole="button" onPress={() => void rosterQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry roster</Text></Pressable></> : <ActivityIndicator color={colors.forest} accessibilityLabel="Loading assessment roster" />}<Pressable accessibilityRole="button" onPress={onBack} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Back to assessments</Text></Pressable></View>;
  return <><View style={styles.rosterWrap}>
    <Pressable accessibilityRole="button" onPress={onBack} style={styles.backToAssignments}><Text style={styles.backToAssignmentsText}>‹ Back to assessments</Text></Pressable>
    <View style={styles.rosterHeading}><Text style={styles.recordTitle}>{roster.assessment.className} · {roster.assessment.subjectName}</Text><Text style={styles.recordMeta}>{roster.assessment.periodName} · {roster.assessment.academicYear} · {roster.assessment.assessmentMode} mode{roster.assessment.policyVersion ? ` · policy v${roster.assessment.policyVersion}` : " · default policy"} · out of {roster.assessment.maxMark}</Text></View>
    <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Completion {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) !== "MISSING").length}/{roster.students.length} · Missing {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "MISSING").length} · Absent {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "ABSENT").length} · Exempt {roster.students.filter((student) => (statusDrafts[student.enrollmentId] ?? student.status) === "EXEMPT").length}</Text></View>
    {roster.assessment.assessmentMode !== "NUMERIC" && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{roster.assessment.assessmentMode === "MIXED" ? "Choose a numeric mark or competency level for each learner." : "Choose a configured competency level for each learner."}</Text></View>}
    {roster.locked && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>This result run is locked. Marks are read-only until an authorized school leader reopens it.</Text></View>}
    {rosterQuery.isError && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>Showing the last loaded roster. Refresh failed; mark drafts and unsaved inputs are still on this device.</Text><Pressable accessibilityRole="button" onPress={() => void rosterQuery.refetch()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry roster refresh</Text></Pressable></View>}
    {drafts.filter((item) => item.value.assessmentId === assessmentId).length > 0 && <View style={styles.readOnlyBox}><Text style={styles.readOnlyText}>{drafts.filter((item) => item.value.assessmentId === assessmentId).length} local/server draft(s) · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "queued").length} queued · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "syncing").length} syncing · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "conflict").length} conflict(s) · {drafts.filter((item) => item.value.assessmentId === assessmentId && item.state === "rejected").length} rejected</Text>{drafts.filter((item) => item.value.assessmentId === assessmentId && item.lastError).slice(0, 2).map((item) => <Text key={item.id} style={styles.readOnlyText}>{item.value.enrollmentId.slice(0, 8)}: {item.lastError} · attempts {item.attempts}</Text>)}<Pressable accessibilityRole="button" accessibilityState={{ disabled: syncing, busy: syncing }} disabled={syncing} onPress={() => { setError(""); syncMutation.mutate(); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{syncing ? "Syncing…" : "Sync saved marks"}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ disabled: syncing }} disabled={syncing} onPress={() => setDismissDraftsOpen(true)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Dismiss conflicts and rejected drafts</Text></Pressable></View>}
    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    {roster.students.map((student) => <View key={student.enrollmentId} style={[styles.markRow, compact && styles.markRowCompact]}>
      <View style={[styles.markIdentity, compact && styles.markIdentityCompact]}><Text style={styles.recordTitle}>{student.fullName}</Text><Text style={styles.recordMeta}>{student.matricule} · {student.status.toLowerCase()}</Text></View>
      {roster.assessment.assessmentMode !== "COMPETENCY" && <TextInput value={scoreDrafts[student.enrollmentId] ?? ""} onChangeText={(value) => { setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: value })); if (value) setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} editable={!roster.locked && !(saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId)} keyboardType="decimal-pad" accessibilityLabel={`${student.fullName} mark out of ${roster.assessment.maxMark}`} placeholder="Numeric mark" style={styles.markInput} />}
      {roster.assessment.assessmentMode !== "NUMERIC" && (roster.assessment.gradingPolicy?.competencyLevels ?? []).map((level) => <Pressable key={level.code} accessibilityRole="button" accessibilityState={{ selected: competencyDrafts[student.enrollmentId] === level.code, disabled: roster.locked || (saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId) }} disabled={roster.locked || (saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId)} onPress={() => { setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === level.code ? "" : level.code })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{level.code} · {level.label}</Text></Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel={statusDrafts[student.enrollmentId] === "ABSENT" ? `Remove absent status for ${student.fullName}` : `Mark ${student.fullName} absent`} accessibilityState={{ selected: statusDrafts[student.enrollmentId] === "ABSENT", disabled: roster.locked }} disabled={roster.locked} onPress={() => { setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === "ABSENT" ? "MISSING" : "ABSENT" })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={[styles.absentButton, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentButtonSelected]}><Text style={[styles.absentText, statusDrafts[student.enrollmentId] === "ABSENT" && styles.absentTextSelected]}>Absent</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={statusDrafts[student.enrollmentId] === "EXEMPT" ? `Remove exempt status for ${student.fullName}` : `Mark ${student.fullName} exempt`} accessibilityState={{ selected: statusDrafts[student.enrollmentId] === "EXEMPT", disabled: roster.locked }} disabled={roster.locked} onPress={() => { setStatusDrafts((current) => ({ ...current, [student.enrollmentId]: current[student.enrollmentId] === "EXEMPT" ? "MISSING" : "EXEMPT" })); setScoreDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); setCompetencyDrafts((current) => ({ ...current, [student.enrollmentId]: "" })); }} style={[styles.absentButton, statusDrafts[student.enrollmentId] === "EXEMPT" && styles.absentButtonSelected]}><Text style={[styles.absentText, statusDrafts[student.enrollmentId] === "EXEMPT" && styles.absentTextSelected]}>Exempt</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Save mark for ${student.fullName}`} accessibilityState={{ disabled: roster.locked || (saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId), busy: saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId }} disabled={roster.locked || (roster.assessment.assessmentMode === "COMPETENCY" && !competencyDrafts[student.enrollmentId]) || (saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId)} onPress={() => { setError(""); saveMutation.mutate(student); }} style={[styles.markSaveButton, roster.locked && styles.markSaveDisabled]}>{saveMutation.isPending && saveMutation.variables?.enrollmentId === student.enrollmentId ? <ActivityIndicator color="white" accessibilityLabel="Saving mark" /> : <Text style={styles.markSaveText}>Save</Text>}</Pressable>
    </View>)}
    {roster.students.length === 0 && <Text style={styles.emptyBody}>No active students are enrolled in this class for the selected academic year.</Text>}
  </View><ConfirmSheet visible={dismissDraftsOpen} title="Dismiss unresolved mark drafts?" description="This removes conflict and rejected drafts for this assessment from this device. Queued drafts are kept." cancelLabel="Keep drafts" confirmLabel="Dismiss drafts" destructive onCancel={() => setDismissDraftsOpen(false)} onConfirm={() => { setDismissDraftsOpen(false); const unresolved = drafts.filter((item) => item.value.assessmentId === assessmentId && item.state !== "queued"); void Promise.all(unresolved.map((item) => removeMarkDraft(item.id))).then(() => pendingMarkDrafts(tenantId, actorId)).then(setDrafts); }} /></>;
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
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 }, settingsButton: { minHeight: 48, paddingLeft: 8, flexDirection: "row", alignItems: "center", gap: 7 }, settingsLabel: { fontFamily: fontFamily.semibold, color: colors.forest, fontSize: 12 }, language: { minWidth: 48, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }, languageText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 12 }, avatar: { width: 42, height: 42, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#e8f2ea" }, avatarImage: { width: "100%", height: "100%" }, avatarText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13 },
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
  modalScrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(12, 24, 18, 0.42)" }, sheet: { maxHeight: "85%", paddingHorizontal: space.md, paddingTop: 9, paddingBottom: space.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface }, sheetTablet: { width: "100%", maxWidth: 680, alignSelf: "center", borderRadius: 24 }, sheetHandle: { width: 38, height: 4, alignSelf: "center", borderRadius: 3, backgroundColor: colors.line }, sheetTitle: { fontFamily: fontFamily.display, marginTop: space.md, color: colors.ink, fontSize: 22, fontWeight: "700" }, sheetSubtitle: { fontFamily: fontFamily.regular, marginTop: 3, marginBottom: 8, color: colors.muted, fontSize: 13 }, sheetRow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 13, borderBottomWidth: 1, borderBottomColor: colors.line }, sheetRowIcon: { width: 26, color: colors.forest, fontFamily: fontFamily.bold, fontSize: 18, textAlign: "center" }, sheetRowText: { flex: 1, fontFamily: fontFamily.semibold, color: colors.ink }, sheetChevron: { color: colors.muted, fontSize: 21 }, confirmAction: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, borderRadius: radius.md }, confirmCancel: { backgroundColor: "#edf5ef" }, confirmPrimary: { backgroundColor: colors.forest }, confirmDestructive: { backgroundColor: "#fff0ef" }, confirmPrimaryText: { fontFamily: fontFamily.bold, color: "white" }, confirmDestructiveText: { fontFamily: fontFamily.bold, color: colors.danger }, moreActionsButton: { minHeight: 40, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface }, moreActionsText: { fontFamily: fontFamily.semibold, color: colors.forest, fontSize: 12 }, moreActionsChevron: { color: colors.muted, fontSize: 14 }, actionsPanel: { gap: 4, padding: 9, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: "#f8faf7" }, cancelButton: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 12, borderRadius: radius.md, backgroundColor: "#edf5ef" }, cancelText: { fontFamily: fontFamily.bold, color: colors.forest },
});

const filterStyles = StyleSheet.create({
  filterTrigger: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 9, marginTop: 8, paddingHorizontal: 13, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  filterTriggerText: { fontFamily: fontFamily.semibold, color: colors.forest, fontSize: 13 },
  filterTriggerChevron: { color: colors.muted, fontSize: 14 },
  filterSheetHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  filterResetText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13 },
  filterSheetBody: { maxHeight: 430, marginTop: 12 },
  filterChoiceWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 12 },
  filterSheetActions: { flexDirection: "row", gap: 9, marginTop: 12 },
  filterCancelButton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md },
  filterApplyButton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.forest },
  filterApplyText: { fontFamily: fontFamily.bold, color: colors.surface },
});
