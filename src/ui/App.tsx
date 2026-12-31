import { useEffect, useRef, useState } from 'react';
import { game, useGame } from '../game';
import { PinDock } from './components/common';
import { ItemMenuHost } from './components/ItemMenu';
import { TutorialChoice, TutorialCoach } from './components/TutorialCoach';
import { PinnedCurrencies } from './components/CurrencyPins';
import { JournalDialog, OfflineModal, PhoneBar, Sidebar, Toasts, useFlaskHotkeys, usePage, XpBar, type Page } from './Layout';
import { CampaignPage } from './pages/CampaignPage';
import { CombatPage } from './pages/CombatPage';
import { SkillGemsPage } from './pages/SkillGemsPage';
import { InventoryPage } from './pages/InventoryPage';
import { GuildStashPage, type GuildStashCategory } from './pages/GuildStashPage';
import { HideoutPage } from './pages/HideoutPage';
import { MapDevicePage } from './pages/MapDevicePage';
import { CodexPage } from './pages/CodexPage';
import { SkillPage } from './pages/SkillPage';
import { FishingPage } from './pages/FishingPage';
import { MasteryPage } from './pages/MasteryPage';
import { SettingsPage } from './pages/SettingsPage';
import { MarketPage } from './pages/MarketPage';
import { TraderPage } from './pages/TraderPage';
import { TreePage } from './pages/TreePage';
import { AccountModal, AccountScreen, CharacterCreate, CharacterSelect, FallenScreen, NewPasswordModal, SandboxBanner, TitleScreen } from './screens/Screens';
import { IntroBumper } from './components/IntroBumper';
import { safeStorage, shouldPlayIntro } from '../platform/intro';
import { AdminMailNotice } from './components/AdminInbox';
import { FellingCards } from './components/FellingCards';
import { PageErrorBoundary } from './components/PageErrorBoundary';
import { AdminPage } from './pages/AdminPage';
import { preloadHeroMotion } from './components/HeroPose';

// Admin is in the main bundle on purpose. As a separate lazy chunk it went black whenever a release landed while the
// game was open: the old chunk file was gone, and the failed load took the whole app down. It's a few kB.

function Content({ page, go, questMapZone, showQuestOnMap, guildCategory, openGuildStash, focusStash }: {
  page: Page;
  go: (p: Page) => void;
  questMapZone: string | null;
  showQuestOnMap: (zoneId: string) => void;
  guildCategory: GuildStashCategory;
  openGuildStash: (category: GuildStashCategory) => void;
  /** a Stash link was followed: Inventory opens scrolled to the stash */
  focusStash: boolean;
}) {
  switch (page) {
    case 'hideout':
      return <HideoutPage go={go} />;
    case 'combat':
      return <CombatPage go={go} />;
    case 'campaign':
      return <CampaignPage key={game.state.character.id} go={go} initialQuestZone={questMapZone} />;
    case 'codex':
      return <CodexPage onSelectZone={showQuestOnMap} />;
    case 'maps':
      return <MapDevicePage go={go} openGuildMaps={() => openGuildStash('maps')} />;
    case 'skills':
      return <SkillGemsPage go={go} />;
    case 'tree':
      return <TreePage />;
    // Stash and the Crafting Bench are part of the Inventory screen now; old links to them land there
    case 'equipment':
    case 'bench':
    case 'stash':
      return <InventoryPage go={go} openGuildStash={openGuildStash} focusStash={focusStash} />;
    case 'guild-stash':
      return <GuildStashPage go={go} initialCategory={guildCategory} />;
    case 'vendor':
      return <TraderPage />;
    case 'market':
      return <MarketPage />;
    case 'settings':
      return <SettingsPage />;
    case 'admin':
      return game.isAdmin ? <AdminPage /> : <SettingsPage />;
    case 'fishing':
      return <FishingPage go={go} />;
    case 'greenhouse':
      return <SkillPage key="greenhouse" skill="harvesting" room="greenhouse" go={go} />;
    case 'mastery':
      return <MasteryPage go={go} />;
    default:
      return <SkillPage key={page} skill={page} go={go} />;
  }
}

function GameScreen() {
  const s = useGame();
  useEffect(() => { void preloadHeroMotion(s.character.classId); }, [s.character.classId]);
  const [page, setPage] = usePage();
  const [questMapZone, setQuestMapZone] = useState<string | null>(null);
  const [guildCategory, setGuildCategory] = useState<GuildStashCategory>('gear');
  const [focusStash, setFocusStash] = useState(false);
  const [journalOpen,setJournalOpen]=useState(false);
  /** phones: the full menu is over the page */
  const [menu, setMenu] = useState(false);
  // the Stash and Crafting Bench pages became the Inventory screen: send old links there so the sidebar lights up
  const go = (p: Page) => {
    setMenu(false);
    setQuestMapZone(null);
    setFocusStash(p === 'stash');
    setPage(p === 'stash' || p === 'bench' ? 'equipment' : p);
  };
  const openGuildStash = (category: GuildStashCategory) => {
    setGuildCategory(category);
    go('guild-stash');
  };
  const showQuestOnMap = (zoneId: string) => {
    setQuestMapZone(zoneId);
    setPage('campaign');
  };
  useFlaskHotkeys();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // On phones the whole shell scrolls, including navigation.
    mainRef.current?.closest('.app')?.scrollTo({ top: 0 });
    mainRef.current?.parentElement?.scrollTo({ top: 0 });
    mainRef.current?.scrollTo({ top: 0 });
  }, [page]);
  return (
    <div className={`app ${page === 'hideout' ? 'hideout-app' : ''} ${s.settings.reducedMotion ? 'reduced-motion' : ''} ${menu ? 'menu-open' : ''}`}>
      <Sidebar page={page} go={go} openJournal={() => { setMenu(false); setJournalOpen(true); }} />
      <div className="game-content">
        <PinnedCurrencies s={s} />
        <main className="main" ref={mainRef}>
          <SandboxBanner />
          {page !== 'settings' && <AdminMailNotice open={() => go('settings')} />}
          <PageErrorBoundary key={page} where={`page:${page}`} onLeave={() => go('hideout')}>
            <Content page={page} go={go} questMapZone={questMapZone} showQuestOnMap={showQuestOnMap} guildCategory={guildCategory} openGuildStash={openGuildStash} focusStash={focusStash} />
          </PageErrorBoundary>
        </main>
      </div>
      {journalOpen&&<PageErrorBoundary where="journal" onLeave={()=>setJournalOpen(false)}><JournalDialog onClose={()=>setJournalOpen(false)}/></PageErrorBoundary>}
      <XpBar />
      <PhoneBar page={page} go={go} open={menu} setOpen={setMenu} />
      <PinDock />
      <ItemMenuHost />
      <OfflineModal onOpenDesk={() => setPage('archaeology')} />
      <FellingCards />
      <TutorialCoach page={page} go={go} />
      <TutorialChoice />
      <AccountModal />
    </div>
  );
}

export function App() {
  useGame();
  const [showIntro, setShowIntro] = useState(() => shouldPlayIntro(safeStorage(), location.search));
  return (
    <>
      {game.screen === 'title' && (
        <>
          <TitleScreen />
          {showIntro && <IntroBumper onDone={() => setShowIntro(false)} />}
        </>
      )}
      {game.screen === 'menu' && <AccountScreen />}
      {game.screen === 'select' && <CharacterSelect />}
      {game.screen === 'create' && <CharacterCreate />}
      {game.screen === 'game' && <GameScreen />}
      {game.screen === 'fallen' && <FallenScreen />}
      <NewPasswordModal />
      <Toasts />
    </>
  );
}
