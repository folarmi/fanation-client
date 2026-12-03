import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAppStore, useT } from "@/lib/core";
import { Avatar, FanationMark, Icon, Logo, Menu } from "@/lib/ui";
import { FAN_NAV, FAN_TABS, STUDIO_NAV, STUDIO_TABS } from "@/components/nav";
const ALL_NAV = [...FAN_NAV, ...STUDIO_NAV];
import { ThemeToggle } from "@/components/theme";
import { ModalHost } from "@/components/modals";
import { ChatPopups } from "@/components/chat-popups";
import RouteFallback from "@/components/route-fallback";
import { SearchResults } from "@/components/search-results";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useAppSelector } from "@/services/hook";
import { RootState } from "@/services/store";
import { getFCMToken, syncFcmToken } from "@/services/firebase";
import { useWallet } from "@/hooks/useFinance";

/**
 * One account, two modes: Browse (fan) ⇄ Studio (creator). Route prefix decides
 * the surface. This is the router's layout route — every authenticated page
 * renders through the `<Outlet />` below.
 *
 * Navigation exists twice on purpose. Above 900px it is the sidebar. Below it the
 * sidebar is display:none and the bottom tab bar plus the More drawer take over —
 * the same four-plus-More shape every social app uses on a phone, because the top
 * of a tall screen is not where a thumb lives.
 */
export default function AppLayout() {
  const pathname = useLocation().pathname;
  const navigate = useNavigate();
  const t = useT();
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const myProfileQuery = useFetchProfile(userObject, true);
  const myProfileData = myProfileQuery?.data?.data;

  // const authed = useAppStore((s) => s.authed);
  // Was useAppStore((s) => s.coins) — a local-only mock balance seeded to a
  // fixed 12400 and only ever adjusted by local Gift/Tip spends (app-store.ts),
  // never synced from the real account. GET finances/wallet's coinBalance is
  // the real figure (same field wallet.tsx's own "Coin balance" card reads).
  const { data: walletData } = useWallet();
  const coins = walletData?.data?.coinBalance ?? 0;
  const profile = useAppStore((s) => s.profile);
  // Was useAppStore((s) => s.isCreator) — a local-only mock flag that only
  // ever flips true from clicking this exact "Become a creator" button
  // (see app-store.ts), never synced from the real account. A genuine
  // creator's actual role never set it, so the prompt kept showing for
  // creators too. userObject.role is the real signed-in role.
  const isCreator = userObject?.role === "CREATOR";
  const openModal = useAppStore((s) => s.openModal);
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const studio = pathname.startsWith("/studio");
  /* Reels is the one route that wants the whole window. The sidebar stays — every
     destination is still one click away — but it drops to an icon rail, which is
     172px of width handed to a 9:16 video that is sized off exactly that number
     (`--side-w`, in styles.css). Instagram collapses its own nav here for the
     same reason. Nothing else in the shell changes. */
  const immersive = pathname === "/reels";
  /* Same icon-rail treatment reels gets automatically, just user-triggered —
     a grid page (Live, Explore) wants the width back without switching routes.
     `.immersive` is what actually drives the CSS; reusing it here means the
     collapse toggle needs no styles of its own. Reels ignores the toggle
     entirely (it renders only when `!immersive`), so `railMode` there is
     always exactly `immersive`. */
  const railMode = immersive || collapsed;
  /* A live stream carries its own channels rail (D-live-directory-restyle),
     so the main sidebar would just be a second one competing for the same
     strip of width — dropped entirely here, the way Twitch's own nav goes
     away on a channel page. Route-derived, not stored, so leaving the page
     brings it straight back with no state to reset. */
  const hideSidebar = pathname.startsWith("/live/");
  // A non-creator can reach /studio/verify (the real become-a-creator
  // flow — require-creator.tsx exempts just that one route) but nothing
  // else under /studio/*, so the full STUDIO_NAV would show a sidebar full
  // of links that immediately bounce them back out. Narrowed to the one
  // link that actually works for them.
  const nav = studio
    ? isCreator
      ? STUDIO_NAV
      : STUDIO_NAV.filter(([href]) => href === "/studio/verify")
    : FAN_NAV;
  const tabs = studio ? STUDIO_TABS : FAN_TABS;
  /* A back arrow only earns its place on a page someone drilled into — a
     creator profile, a post — not on any destination that already has its
     own sidebar link. Exact match against the current mode's nav list is
     what tells the two apart. */
  const isTopLevel = nav.some(([href]) => href === pathname);

  // Any navigation closes the drawer, including a tap on a link inside it.
  useEffect(() => setMenu(false), [pathname]);

  // Route title + focus management on every navigation.
  useEffect(() => {
    const entry = ALL_NAV.find(([href]) => pathname === href || pathname.startsWith(href + "/"));
    document.title = entry ? `${t(entry[1])} · Fanation` : "Fanation";
    const el = document.getElementById("main-content");
    if (el) el.focus({ preventScroll: true });
  }, [pathname, t]);

  // The drawer is fixed and scrolls its own content; the page behind it must not.
  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menu]);

  // FCM tokens rotate; login only ever sends the token once, at sign-in.
  // Re-syncing once per authenticated app session (not on every render —
  // only when the signed-in account changes) means a token that rotated
  // mid-session still reaches the backend without forcing a fresh login.
  // getFCMToken() itself no-ops if notification permission was never
  // granted, so this is silent for anyone who hasn't opted in.
  useEffect(() => {
    if (!userObject?.email) return;
    let cancelled = false;
    getFCMToken().then((token) => {
      if (!cancelled && token) syncFcmToken(token);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userObject?.email]);

  // if (!authed) return null;

  const navLinks = nav.map(([href, label, icon]) => (
    <Link
      key={href}
      to={href}
      title={t(label)}
      className={"navi" + (pathname === href ? " on" : "")}
    >
      <Icon n={icon} s={24} solid />
      <span className="navlabel">{t(label)}</span>
    </Link>
  ));

  /* Sits right under Settings, but outside the nav list's own container — its
     own control, in its original shape, just moved up from beside the account
     card to directly below the last nav link. */
  const switchButton =
    !studio && !isCreator ? (
      <button
        className="btn btn-blue btn-sm btn-block"
        onClick={() => navigate("/studio/verify")}
      >
        <Icon n="star" s={15} solid />
        {t("become_creator")}
      </button>
    ) : (
      <button
        className="btn btn-ghost btn-sm btn-block"
        onClick={() => navigate(studio ? "/feed" : "/studio")}
      >
        <Icon n={studio ? "home" : "star"} s={15} />
        {studio ? t("switch_to_browsing") : t("switch_to_studio")}
      </button>
    );

  /* Matches X's account control: the whole row is the trigger, and clicking it
     opens a small menu above it (there is nowhere below it to open into — this
     card sits at the bottom of the sidebar) rather than exposing sign-out as
     its own separate button in the row. */
  const account = (
    <div className="col gap8" style={{ marginTop: 12 }}>
      <Menu
        placement="top"
        align="left"
        triggerClassName="row gap10"
        triggerStyle={{ padding: 12, width: "100%", cursor: "pointer" }}
        trigger={
          <>
            <Avatar
              name={profile.name}
              size={38}
              src={myProfileData?.profileImageUrl}
              initialsOnly
            />
            <div className="col grow" style={{ minWidth: 0 }}>
              <span
                className="b6 t14 uname"
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  display: "block",
                }}
              >
                {myProfileData?.fullName}
              </span>
              <span className="muted t12">@{myProfileData?.username}</span>
            </div>
            <Icon n="more" s={17} c="var(--muted)" />
          </>
        }
        items={[
          {
            t: `${t("log_out")} @${myProfileData?.username}`,
            fn: () => openModal("logout"),
          },
        ]}
      />
    </div>
  );

  /* The same two actions the account card carries, in a shape that collapses.
     A 76px rail cannot hold a card with a handle in it, and an icon rail you
     cannot sign out of is worse than a wide one. */
  const accountRail = (
    <div className="col gap4" style={{ marginTop: 12 }}>
      {!studio && !isCreator ? (
        <button
          className="navi"
          title={t("become_creator")}
          style={{ color: "var(--blue-ink)" }}
          onClick={() => navigate("/studio/verify")}
        >
          <Icon n="star" s={19} solid />
          <span className="navlabel">{t("become_creator")}</span>
        </button>
      ) : (
        <button
          className="navi"
          title={studio ? t("switch_to_browsing") : t("switch_to_studio")}
          onClick={() => navigate(studio ? "/feed" : "/studio")}
        >
          <Icon n={studio ? "home" : "star"} s={19} />
          <span className="navlabel">
            {studio ? t("switch_to_browsing") : t("switch_to_studio")}
          </span>
        </button>
      )}
      <button
        className="navi"
        title={t("sign_out")}
        onClick={() => openModal("logout")}
      >
        <Icon n="logout" s={19} />
        <span className="navlabel">{t("sign_out")}</span>
      </button>
    </div>
  );

  return (
    <div className={"app" + (railMode ? " immersive" : "") + (hideSidebar ? " no-side" : "")}>
      <a href="#main-content" className="skip-link">{t("skip_to_main")}</a>
      {!hideSidebar && (
        <div className="side">
          <div className="sidelogo">
            {railMode ? <FanationMark size={30} title="Fanation" /> : <Logo />}
          </div>
          {!immersive && (
            <button
              className="navi"
              title={collapsed ? t("expand") : t("collapse")}
              onClick={() => setCollapsed((v) => !v)}
            >
              <span
                className="row"
                style={{ transform: collapsed ? undefined : "rotate(180deg)" }}
              >
                <Icon n="chevronRight" s={18} />
              </span>
              <span className="navlabel">
                {collapsed ? t("expand") : t("collapse")}
              </span>
            </button>
          )}
          <div className="col gap4 grow">
            <nav aria-label={t("main_nav")} className="col gap6" style={{ overflowY: "auto" }}>
              {navLinks}
            </nav>
            {!railMode && <div style={{ marginTop: 12 }}>{switchButton}</div>}
          </div>
          {railMode ? accountRail : account}
        </div>
      )}

      <div className="main">
        <header className="topbar">
          {!isTopLevel && (
            <button
              className="btn btn-ghost btn-sm"
              style={{ transform: "rotate(180deg)", flex: "none" }}
              onClick={() => navigate(-1)}
              aria-label="Go back"
            >
              <Icon n="arrow" s={17} />
            </button>
          )}
          {/* Balances the trailing `.grow` below so `.search` sits centered on
              a desktop instead of flush left. Hidden with it below 900px —
              on a phone the search field just wants to fill the bar, not
              center in it. */}
          <div className="grow hide-sm" />
          <SearchResults />
          <div className="grow" />
          {/* Browse ⇄ Studio. Hidden on a phone — the drawer carries the same switch,
              and five controls do not fit across 390px without shrinking the search
              field to nothing. */}
          <div
            className="row hide-sm"
            style={{
              background: "var(--fill)",
              borderRadius: 999,
              padding: 3,
            }}
          >
            {(
              [
                ["fan", "browse", "/feed"],
                ["creator", "studio_toggle", "/studio"],
              ] as const
            ).map(([k, label, href]) => (
              <button
                key={k}
                onClick={() => navigate(href)}
                style={{
                  padding: "6px 13px",
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 600,
                  background:
                    (k === "creator") === studio
                      ? "var(--blue)"
                      : "transparent",
                  color:
                    (k === "creator") === studio ? "#04122a" : "var(--muted)",
                }}
              >
                {t(label)}
              </button>
            ))}
          </div>
          <ThemeToggle />
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => openModal("coins")}
          >
            <Icon n="coin" s={15} c="var(--amber-ink)" />
            {coins.toLocaleString()}
          </button>
          {/* Only a creator can post — this was showing for every account
              regardless of role. feed.tsx's own embedded composer was
              already gated on isCreator; this header button was the one
              place a viewer could still reach PostComposer. */}
          {isCreator && (
            <button
              className="btn btn-blue btn-sm"
              aria-label={t("create")}
              onClick={() => openModal("compose")}
            >
              <Icon n="plus" s={15} />
              <span className="hide-sm" aria-hidden="true">{t("create")}</span>
            </button>
          )}
        </header>
        {/* The boundary sits here rather than around <Routes>, so a split
            chunk arriving swaps only the content area — the sidebar, topbar
            and tab bar never unmount and never blink. */}
        <Suspense fallback={<RouteFallback />}>
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </Suspense>
      </div>

      {/* Phone navigation. `.tabbar` is display:none above 900px, so nothing here
          renders on a desktop and the drawer below can never be opened there. */}
      <nav className="tabbar">
        {tabs.map(([href, label, icon]) => (
          <Link
            key={href}
            to={href}
            className={"tabi" + (pathname === href ? " on" : "")}
          >
            <Icon n={icon} s={20} />
            {t(label)}
          </Link>
        ))}
        <button
          className={"tabi" + (menu ? " on" : "")}
          onClick={() => setMenu(true)}
          aria-label="More"
        >
          <Icon n="menu" s={20} />
          More
        </button>
      </nav>

      {menu && (
        <>
          <div className="scrim" onClick={() => setMenu(false)} />
          <div className="navdrawer">
            <div className="row between" style={{ padding: "0 4px 18px" }}>
              <Logo />
              <button onClick={() => setMenu(false)} aria-label="Close menu">
                <Icon n="x" s={20} c="var(--muted)" />
              </button>
            </div>
            <div className="col gap4 grow">
              <div className="col gap6">{navLinks}</div>
              <div style={{ marginTop: 12 }}>{switchButton}</div>
            </div>
            {account}
          </div>
        </>
      )}

      <ModalHost />
      <ChatPopups />
    </div>
  );
}
