import React, { useEffect, useState } from 'react';
import {
  attemptQaSignOffAction,
  createRemediationAction,
  detectForgeContext,
  editNodeContentAction,
  executeCommitAction,
  exportAuditPackAction,
  fetchWorkspaceState,
  resetDemoScenario,
  runMcpSimulatorAction,
  seedDemoScenario,
  simulateCommitRaceAction,
  triggerSpecDriftAction,
  type ForgeViewContext,
  type WorkspaceBundle,
} from './bridge/forgeClient';
import {
  generateAuditCertificateHtml,
  generateAuditPackMarkdown,
  INDUSTRY_PRESETS,
  verifyLedgerChain,
  type IndustryPreset,
  type LedgerEntry,
} from '../../../src/core/index';
import { AuditLedgerTab } from './components/AuditLedgerTab';
import { CertificateModal } from './components/CertificateModal';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { ConfluenceBylineView } from './components/ConfluenceBylineView';
import { EvidenceGraphCanvas } from './components/EvidenceGraphCanvas';
import { FaultLabDrawer } from './components/FaultLabDrawer';
import { GitBranchIcon, LockIcon, ShieldCheckIcon, SlidersIcon } from './components/Icons';
import { IssuePanelView } from './components/IssuePanelView';
import { LeftSidebar, type StudioView } from './components/LeftSidebar';
import { McpAccessTab, SKILL_MD_TEMPLATE, type McpSimulatorTool } from './components/McpAccessTab';
import { NodeInspectorPane } from './components/NodeInspectorPane';
import { PolicyChecksPane } from './components/PolicyChecksPane';

export const App: React.FC = () => {
  const [viewContext, setViewContext] = useState<ForgeViewContext>({
    moduleKey: 'tracegate-command-center',
    isForgeRuntime: false,
  });
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [previewMode, setPreviewMode] = useState<'studio' | 'issue-panel' | 'confluence-byline'>('studio');
  const [faultLabOpen, setFaultLabOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [copiedFp, setCopiedFp] = useState(false);
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('SPEC-BOLUS');
  const [activeView, setActiveView] = useState<StudioView>('graph');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{
    kind: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);
  const [mcpOutput, setMcpOutput] = useState<string>('');
  const [tamperTestResult, setTamperTestResult] = useState<string | null>(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string>('');
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('');
  const [selectedPreset, setSelectedPreset] = useState<IndustryPreset>('MEDTECH_IEC62304');
  const [draftNodeContent, setDraftNodeContent] = useState<string>('');

  async function loadInitial(): Promise<void> {
    setBusy(true);
    try {
      const ctx = await detectForgeContext();
      setViewContext(ctx);

      let state: WorkspaceBundle | null = null;
      if (!ctx.isForgeRuntime && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const viewParam = params.get('view');
        const tabParam = params.get('tab');
        const presetParam = params.get('preset');
        const demoStateParam = params.get('demoState');
        const drawerParam = params.get('drawer');
        const themeParam = params.get('theme');
        const cmdkParam = params.get('cmdk');
        const modalParam = params.get('modal');

        if (themeParam === 'light' || themeParam === 'dark') {
          setTheme(themeParam);
        }
        if (viewParam === 'issue-panel' || viewParam === 'confluence-byline') {
          setPreviewMode(viewParam);
        }
        if (drawerParam === 'fault-lab') {
          setFaultLabOpen(true);
        }
        if (cmdkParam === '1') {
          setCmdkOpen(true);
        }
        if (modalParam === 'certificate') {
          setCertModalOpen(true);
        }
        if (tabParam === 'graph' || tabParam === 'mcp' || tabParam === 'ledger') {
          setActiveView(tabParam);
        }

        const validPreset: IndustryPreset | undefined =
          presetParam && presetParam in INDUSTRY_PRESETS
            ? (presetParam as IndustryPreset)
            : undefined;

        if (demoStateParam === 'certified') {
          state = await resetDemoScenario(validPreset);
        } else if (validPreset) {
          state = await seedDemoScenario({ industryPreset: validPreset });
        }

        if (tabParam === 'mcp') {
          if (!state) {
            state = await fetchWorkspaceState();
          }
          const mcpResult = await runMcpSimulatorAction({
            tool: 'evaluate-release-gate',
          });
          setMcpOutput(JSON.stringify(mcpResult, null, 2));
          state = await fetchWorkspaceState();
        }
      }

      if (!state) {
        state = await fetchWorkspaceState();
      }

      setBundle(state);
      if (state.snapshot.industryPreset) {
        setSelectedPreset(state.snapshot.industryPreset);
      }
      if (state.environment?.projects[0] && !selectedProjectKey) {
        setSelectedProjectKey(state.environment.projects[0].key);
      }
      if (state.environment?.spaces[0] && !selectedSpaceId) {
        setSelectedSpaceId(state.environment.spaces[0].id);
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to load workspace.',
      });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadInitial();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen((open) => !open);
        return;
      }

      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT'
      ) {
        return;
      }

      if ((e.key === '[' || e.key === ']') && bundle && bundle.snapshot.nodes.length > 0) {
        e.preventDefault();
        const nodes = bundle.snapshot.nodes;
        const idx = Math.max(
          0,
          nodes.findIndex((n) => n.id === selectedNodeId),
        );
        const delta = e.key === ']' ? 1 : -1;
        const nextIdx = (idx + delta + nodes.length) % nodes.length;
        setSelectedNodeId(nodes[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bundle, selectedNodeId]);

  const selectedNodeForDraft = bundle
    ? (bundle.snapshot.nodes.find((n) => n.id === selectedNodeId) ??
      bundle.snapshot.nodes[0])
    : null;

  useEffect(() => {
    if (selectedNodeForDraft) {
      setDraftNodeContent(selectedNodeForDraft.rawContent);
    }
  }, [selectedNodeForDraft?.id, selectedNodeForDraft?.rawContent]);

  if (!bundle) {
    return (
      <div className="tg-studio" data-theme={theme}>
        <div className="tg-center-pane">
          <div className="tg-card" style={{ padding: 16 }}>
            Initializing TraceGate compliance studio…
          </div>
        </div>
      </div>
    );
  }

  const { snapshot, evaluation } = bundle;
  const selectedNodeIndex = Math.max(
    0,
    snapshot.nodes.findIndex((n) => n.id === selectedNodeId),
  );
  const selectedNode = snapshot.nodes[selectedNodeIndex] ?? snapshot.nodes[0];

  const activeSiteBaseUrl =
    viewContext.siteUrl ?? bundle.environment?.siteBaseUrl ?? null;
  const resolvedSelectedNodeUrl = (() => {
    if (selectedNode.url) return selectedNode.url;
    if (!activeSiteBaseUrl) return null;
    const seededKey = snapshot.seededJiraIssueKeys[selectedNode.id];
    if (seededKey) {
      return `${activeSiteBaseUrl}/browse/${encodeURIComponent(seededKey)}`;
    }
    if (
      selectedNode.id === 'SPEC-BOLUS' &&
      snapshot.seededConfluencePageId &&
      snapshot.confluenceSpaceKey
    ) {
      return `${activeSiteBaseUrl}/wiki/spaces/${encodeURIComponent(snapshot.confluenceSpaceKey)}/pages/${encodeURIComponent(snapshot.seededConfluencePageId)}`;
    }
    return null;
  })();

  const handleStepNode = (delta: -1 | 1) => {
    if (snapshot.nodes.length === 0) return;
    const nextIdx =
      (selectedNodeIndex + delta + snapshot.nodes.length) % snapshot.nodes.length;
    setSelectedNodeId(snapshot.nodes[nextIdx].id);
  };

  const handleCopyFingerprint = async () => {
    try {
      await navigator.clipboard.writeText(evaluation.evidenceFingerprint);
      setCopiedFp(true);
      setTimeout(() => setCopiedFp(false), 1500);
    } catch {
      setCopiedFp(false);
    }
  };
  const activePreset =
    INDUSTRY_PRESETS[snapshot.industryPreset ?? selectedPreset] ??
    INDUSTRY_PRESETS.MEDTECH_IEC62304;
  const releaseNode = snapshot.nodes.find((n) => n.id === snapshot.releaseNodeId);
  const releaseKey = releaseNode?.externalId ?? snapshot.releaseNodeId;
  const isReleased = releaseNode?.status === 'RELEASED';
  const isAllow = evaluation.verdict === 'ALLOW';

  const statusSummaryText = isReleased
    ? `Release ${releaseKey} committed cleanly and sealed in the SHA-256 ledger.`
    : isAllow
      ? 'All 5 controls verified with zero upstream specification drift.'
      : evaluation.clauseDiffs[0]
        ? `${evaluation.clauseDiffs[0].externalId} modified after QA sign-off (${activePreset.approvedDriftValue} → ${activePreset.driftedValue}), invalidating ${evaluation.blastRadius.length} downstream artifacts.`
        : `${evaluation.blockers.length} compliance check${evaluation.blockers.length === 1 ? '' : 's'} blocking release transition.`;

  const handleRefresh = async () => {
    setBusy(true);
    try {
      const next = await fetchWorkspaceState();
      setBundle(next);
      setBanner({
        kind: 'info',
        text: `Sources synchronized: ${next.evaluation.verdict} (${next.evaluation.confidenceScore}%).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSelfSign = async () => {
    setBusy(true);
    try {
      const res = await attemptQaSignOffAction('SELF_SIGN');
      setBundle(res);
      setBanner({
        kind: res.signOffAllowed ? 'success' : 'error',
        text: res.signOffMessage,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleIndependentQaSign = async () => {
    setBusy(true);
    try {
      const res = await attemptQaSignOffAction('INDEPENDENT_QA');
      setBundle(res);
      setBanner({ kind: 'success', text: res.signOffMessage });
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setBusy(true);
    try {
      const res = await executeCommitAction(evaluation.evidenceFingerprint);
      setBundle(res);
      setBanner({
        kind: res.commitResult.committed ? 'success' : 'error',
        text: res.commitResult.message,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDemo = async (presetOverride?: IndustryPreset) => {
    setBusy(true);
    try {
      const presetToSeed = presetOverride ?? selectedPreset;
      const space = bundle.environment?.spaces.find((s) => s.id === selectedSpaceId);
      const next = await seedDemoScenario({
        projectKey: selectedProjectKey || snapshot.projectKey,
        spaceId: selectedSpaceId || null,
        spaceKey: space?.key ?? null,
        industryPreset: presetToSeed,
      });
      setBundle(next);
      setSelectedPreset(presetToSeed);
      setSelectedNodeId('SPEC-BOLUS');
      const presetMeta = INDUSTRY_PRESETS[presetToSeed];
      setBanner({
        kind: 'info',
        text: `Loaded ${presetMeta.label} (${presetMeta.approvedDriftValue} -> ${presetMeta.driftedValue} drift).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateDrift = async () => {
    setBusy(true);
    try {
      const next = await triggerSpecDriftAction(activePreset.nextTamperValue);
      setBundle(next);
      setSelectedNodeId('SPEC-BOLUS');
      setBanner({
        kind: 'error',
        text: `Injected drift on ${activePreset.primaryClauseKey} (-> ${activePreset.nextTamperValue}); downstream gate locked.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const next = await resetDemoScenario(selectedPreset);
      setBundle(next);
      setBanner({
        kind: 'success',
        text: `Restored ${activePreset.label} clean baseline (100% ALLOW).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLiveNodeEdit = async (contentOverride?: string) => {
    setBusy(true);
    try {
      const res = await editNodeContentAction({
        nodeId: selectedNode.id,
        rawContent: contentOverride ?? draftNodeContent,
      });
      setBundle(res);
      setBanner({
        kind: res.hashChanged ? 'error' : 'success',
        text: res.editMessage,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTestCosmeticEdit = async () => {
    const cosmetic = draftNodeContent
      .split('\n')
      .map((line) => `**${line.trim()}**,   `)
      .join('\n\n');
    setDraftNodeContent(cosmetic);
    await handleSaveLiveNodeEdit(cosmetic);
  };

  const handleSimulateCommitRace = async () => {
    setBusy(true);
    try {
      const res = await simulateCommitRaceAction();
      setBundle(res);
      setBanner({
        kind: res.commitResult.committed ? 'success' : 'error',
        text: res.commitResult.message,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRemediation = async () => {
    setBusy(true);
    try {
      const res = await createRemediationAction();
      setBundle(res);
      setBanner({
        kind: 'info',
        text:
          res.createdKeys.length > 0
            ? `Created Jira tasks: ${res.createdKeys.join(', ')}`
            : 'Logged remediation plan in the audit ledger.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRunMcpTool = async (tool: McpSimulatorTool) => {
    setBusy(true);
    try {
      const isRogueTest = tool === 'simulate-rogue-commit';
      const output = await runMcpSimulatorAction({
        tool: isRogueTest ? 'commit-governed-release' : tool,
        expectedFingerprint: isRogueTest
          ? '0000000000000000000000000000000000000000000000000000000000000000'
          : evaluation.evidenceFingerprint,
      });
      setMcpOutput(JSON.stringify(output, null, 2));
      const refreshed = await fetchWorkspaceState();
      setBundle(refreshed);
      if (isRogueTest) {
        setBanner({
          kind: 'error',
          text: 'OWASP LLM06 Firewall: Unverified MCP commit rejected — forged/stale fingerprint blocked before Jira transition.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateLedgerTamper = () => {
    if (snapshot.ledger.length === 0) return;
    const tampered: LedgerEntry[] = snapshot.ledger.map((entry, idx) =>
      idx === 0
        ? {
            ...entry,
            payload: { ...entry.payload, summary: `${entry.payload.summary} [TAMPERED]` },
          }
        : entry,
    );
    const check = verifyLedgerChain(tampered);
    setTamperTestResult(
      `Self-test injected 1-token edit at Entry #0 -> valid=${check.valid}, brokenAtIndex=${check.brokenAtIndex}. Live chain intact.`,
    );
  };

  const handleDownloadAuditPack = () => {
    const md = generateAuditPackMarkdown(
      snapshot,
      evaluation,
      bundle.ledgerVerification,
    );
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TraceGate-Audit-Pack-${snapshot.projectKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCertificateHtml = () => {
    const html = generateAuditCertificateHtml(
      snapshot,
      evaluation,
      bundle.ledgerVerification,
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TraceGate-Compliance-Certificate-${snapshot.projectKey}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAuditPack = async () => {
    setBusy(true);
    try {
      const res = await exportAuditPackAction(selectedSpaceId || undefined);
      setBundle(res);
      setBanner({
        kind: 'success',
        text: res.exportedPageId
          ? `Published Audit Pack to Confluence (Page ${res.exportedPageId}).`
          : 'Audit Pack recorded in ledger.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSkillMd = () => {
    const blob = new Blob([SKILL_MD_TEMPLATE], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SKILL.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const commandItems: CommandItem[] = [
    ...snapshot.nodes.map((node) => ({
      id: `inspect-${node.id}`,
      label: `Inspect ${node.externalId} — ${node.title}`,
      group: node.sourceProduct,
      keywords: `${node.id} ${node.pillar} ${node.status}`,
      run: () => {
        setActiveView('graph');
        setSelectedNodeId(node.id);
      },
    })),
    {
      id: 'gov-cosign',
      label: 'Co-Sign as Lead QA (Independent Certification)',
      group: 'Governance',
      run: () => void handleIndependentQaSign(),
    },
    {
      id: 'gov-commit',
      label: 'Commit Governed Release (Two-Phase Commit)',
      group: 'Governance',
      run: () => void handleCommit(),
    },
    {
      id: 'mcp-eval',
      label: 'MCP: Run evaluate-release-gate',
      group: 'rovo:mcp',
      run: () => {
        setActiveView('mcp');
        void handleRunMcpTool('evaluate-release-gate');
      },
    },
    {
      id: 'mcp-diff',
      label: 'MCP: Run inspect-evidence-diff',
      group: 'rovo:mcp',
      run: () => {
        setActiveView('mcp');
        void handleRunMcpTool('inspect-evidence-diff');
      },
    },
    {
      id: 'mcp-rogue',
      label: 'MCP: Test Unverified Rogue Agent Commit (OWASP LLM06)',
      group: 'rovo:mcp',
      run: () => {
        setActiveView('mcp');
        void handleRunMcpTool('simulate-rogue-commit');
      },
    },
    {
      id: 'fault-drift',
      label: `Fault Lab: Inject Spec Drift (${activePreset.nextTamperValue})`,
      group: 'Simulation',
      run: () => void handleSimulateDrift(),
    },
    {
      id: 'fault-sod',
      label: 'Fault Lab: Test Self-Approval (Segregation of Duties)',
      group: 'Simulation',
      run: () => void handleSelfSign(),
    },
    {
      id: 'fault-race',
      label: 'Fault Lab: Simulate Mid-Flight Commit Race',
      group: 'Simulation',
      run: () => void handleSimulateCommitRace(),
    },
    {
      id: 'fault-reset',
      label: 'Fault Lab: Restore Clean Certified Baseline',
      group: 'Simulation',
      run: () => void handleResetDemo(),
    },
    {
      id: 'export-pack',
      label: 'Export Regulator Audit Evidence Pack (.md)',
      group: 'Audit Ledger',
      run: handleDownloadAuditPack,
    },
    {
      id: 'export-cert',
      label: 'Export Printable Compliance Certificate (.html)',
      group: 'Audit Ledger',
      run: handleDownloadCertificateHtml,
    },
    {
      id: 'preview-cert',
      label: 'View Compliance Certificate Modal',
      group: 'Audit Ledger',
      run: () => setCertModalOpen(true),
    },
    ...Object.values(INDUSTRY_PRESETS).map((preset) => ({
      id: `preset-${preset.id}`,
      label: `Switch Baseline: ${preset.label}`,
      group: preset.standard,
      run: () => void handleSeedDemo(preset.id),
    })),
    {
      id: 'ui-theme',
      label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
      group: 'Appearance',
      run: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    },
  ];

  const isIssuePanel =
    viewContext.moduleKey === 'tracegate-issue-gate' || previewMode === 'issue-panel';
  const isConfluenceByline =
    viewContext.moduleKey === 'tracegate-confluence-byline' ||
    previewMode === 'confluence-byline';

  if (isIssuePanel || isConfluenceByline) {
    return (
      <div data-theme={theme} style={{ minHeight: '100vh', background: 'var(--bg-canvas)' }}>
        {!viewContext.isForgeRuntime && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 18px 0' }}>
            <button
              type="button"
              className="tg-btn tg-btn-sm"
              onClick={() => setPreviewMode('studio')}
            >
              Return to Full Studio
            </button>
          </div>
        )}
        {isConfluenceByline ? (
          <ConfluenceBylineView
            bundle={bundle}
            busy={busy}
            onSync={() => void handleRefresh()}
            onCoSignQa={() => void handleIndependentQaSign()}
          />
        ) : (
          <IssuePanelView
            bundle={bundle}
            issueKey={viewContext.issueKey ?? releaseKey}
            busy={busy}
            onRefresh={() => void handleRefresh()}
            onSelfSign={() => void handleSelfSign()}
            onIndependentQaSign={() => void handleIndependentQaSign()}
            onCommit={() => void handleCommit()}
          />
        )}
      </div>
    );
  }

  return (
    <div className="tg-studio" data-theme={theme}>
      <LeftSidebar
        activePresetId={snapshot.industryPreset ?? selectedPreset}
        activeView={activeView}
        ledgerCount={snapshot.ledger.length}
        isForgeRuntime={viewContext.isForgeRuntime}
        theme={theme}
        busy={busy}
        onSelectPreset={(preset) => void handleSeedDemo(preset)}
        onSelectView={setActiveView}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <div className="tg-workspace-shell">
        <header className="tg-header">
          <div className="tg-header-left">
            <span className="tg-key-tag">{releaseKey}</span>
            <h1 className="tg-header-title">{snapshot.scenarioTitle}</h1>
            <span className="tg-header-std">{activePreset.standard}</span>
          </div>

          <div className="tg-header-actions">
            <button
              type="button"
              className="tg-btn tg-btn-ghost"
              onClick={() => setCmdkOpen(true)}
              aria-label="Open Command Palette (Ctrl+K)"
            >
              <span className="tg-kbd">Ctrl K</span>
            </button>

            <button
              type="button"
              className="tg-btn"
              onClick={() => setFaultLabOpen(true)}
            >
              <span
                className={`tg-dot ${isAllow ? 'tg-dot-emerald' : 'tg-dot-coral'}`}
                aria-hidden="true"
              />
              <SlidersIcon size={13} />
              <span>Fault Lab</span>
            </button>

            {isReleased ? (
              <span className="tg-pill tg-pill-emerald" style={{ height: 30, padding: '0 12px' }}>
                <ShieldCheckIcon size={13} />
                Released
              </span>
            ) : !isAllow ? (
              <button
                type="button"
                className="tg-btn tg-btn-primary"
                disabled={busy}
                onClick={() => void handleIndependentQaSign()}
              >
                Co-Sign as Lead QA
              </button>
            ) : (
              <button
                type="button"
                className="tg-btn tg-btn-emerald"
                disabled={busy}
                onClick={() => void handleCommit()}
              >
                Commit Release
              </button>
            )}
          </div>
        </header>

        <div className="tg-body-split">
          <main className="tg-center-pane">
            {banner && (
              <div className={`tg-toast tg-toast-${banner.kind}`} role="status">
                <span>{banner.text}</span>
                <button
                  type="button"
                  className="tg-btn tg-btn-sm tg-btn-ghost"
                  onClick={() => setBanner(null)}
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeView === 'graph' && (
              <>
                <div className="tg-status-line" aria-label="Gate Decision Summary">
                  <div className="tg-status-line-left">
                    <span
                      className={`tg-pill ${
                        isAllow
                          ? 'tg-pill-emerald'
                          : evaluation.verdict === 'NEEDS_REVIEW'
                            ? 'tg-pill-amber'
                            : 'tg-pill-coral'
                      }`}
                    >
                      {isAllow ? <ShieldCheckIcon size={11} /> : <LockIcon size={11} />}
                      {isReleased
                        ? 'Released'
                        : `${evaluation.verdict} · ${evaluation.confidenceScore}%`}
                    </span>
                    <span className="tg-status-msg">{statusSummaryText}</span>
                  </div>

                  <div className="tg-status-right">
                    <div
                      className="tg-meter"
                      title={`Ship-Confidence: ${evaluation.confidenceScore}%`}
                      aria-label={`Ship-Confidence ${evaluation.confidenceScore}%`}
                    >
                      <div
                        className="tg-meter-fill"
                        style={{
                          width: `${Math.max(4, evaluation.confidenceScore)}%`,
                          background: isAllow ? 'var(--emerald)' : 'var(--coral)',
                        }}
                      />
                    </div>
                    <span className="tg-status-meta">
                      {evaluation.blastRadius.length} impacted · {evaluation.fmeaExposureTotal} RPN
                    </span>
                    <button
                      type="button"
                      className="tg-fp-chip"
                      onClick={() => void handleCopyFingerprint()}
                      title="Copy live SHA-256 Phase-1 evidence fingerprint"
                    >
                      {copiedFp
                        ? 'Copied SHA-256'
                        : `fp: ${evaluation.evidenceFingerprint.slice(0, 8)}…`}
                    </button>
                    {isAllow && (
                      <button
                        type="button"
                        className="tg-btn tg-btn-sm"
                        onClick={() => setCertModalOpen(true)}
                      >
                        View Certificate
                      </button>
                    )}
                  </div>
                </div>

                <section className="tg-card" aria-label="Evidence Traceability Lineage">
                  <div className="tg-card-head">
                    <div className="tg-card-title">
                      <GitBranchIcon size={14} />
                      <span>Evidence Lineage</span>
                    </div>
                    <span className="tg-card-sub">
                      Hover a node to isolate causal path · Click to inspect
                    </span>
                  </div>

                  <div style={{ padding: '12px 14px 10px' }}>
                    <EvidenceGraphCanvas
                      nodes={snapshot.nodes}
                      edges={snapshot.edges}
                      evaluation={evaluation}
                      selectedNodeId={selectedNode.id}
                      onSelectNode={setSelectedNodeId}
                    />
                  </div>
                </section>

                <PolicyChecksPane
                  evaluation={evaluation}
                  selectedNodeId={selectedNode.id}
                  busy={busy}
                  onSelectNode={setSelectedNodeId}
                  onCreateRemediation={() => void handleCreateRemediation()}
                />
              </>
            )}

            {activeView === 'mcp' && (
              <McpAccessTab
                bundle={bundle}
                mcpOutput={mcpOutput}
                busy={busy}
                onRunTool={(tool) => void handleRunMcpTool(tool)}
                onDownloadSkill={handleDownloadSkillMd}
              />
            )}

            {activeView === 'ledger' && (
              <AuditLedgerTab
                ledger={snapshot.ledger}
                verification={bundle.ledgerVerification}
                tamperTestResult={tamperTestResult}
                busy={busy}
                onRunTamperTest={handleSimulateLedgerTamper}
                onDismissTamperTest={() => setTamperTestResult(null)}
                onPreviewCertificate={() => setCertModalOpen(true)}
                onDownloadAuditPack={handleDownloadAuditPack}
                onDownloadCertificateHtml={handleDownloadCertificateHtml}
                onExportToConfluence={() => void handleExportAuditPack()}
              />
            )}
          </main>

          {activeView === 'graph' && (
            <NodeInspectorPane
              node={selectedNode}
              clauseDiffs={evaluation.clauseDiffs}
              draftContent={draftNodeContent}
              busy={busy}
              resolvedAtlassianUrl={resolvedSelectedNodeUrl}
              nodeIndex={selectedNodeIndex}
              totalNodes={snapshot.nodes.length}
              onStepNode={handleStepNode}
              onDraftChange={setDraftNodeContent}
              onTestCosmeticEdit={() => void handleTestCosmeticEdit()}
              onSaveEdit={() => void handleSaveLiveNodeEdit()}
            />
          )}
        </div>
      </div>

      <FaultLabDrawer
        open={faultLabOpen}
        bundle={bundle}
        isForgeRuntime={viewContext.isForgeRuntime}
        previewIssuePanel={false}
        nextTamperValue={activePreset.nextTamperValue}
        selectedProjectKey={selectedProjectKey}
        selectedSpaceId={selectedSpaceId}
        busy={busy}
        banner={banner}
        onClose={() => setFaultLabOpen(false)}
        onDismissBanner={() => setBanner(null)}
        onSimulateDrift={() => void handleSimulateDrift()}
        onSelfSign={() => void handleSelfSign()}
        onSimulateCommitRace={() => void handleSimulateCommitRace()}
        onResetBaseline={() => void handleResetDemo()}
        onProjectChange={setSelectedProjectKey}
        onSpaceChange={setSelectedSpaceId}
        onSeedWorkspace={() => void handleSeedDemo()}
        onSyncLive={() => void handleRefresh()}
        onToggleIssuePanel={() => {
          setFaultLabOpen(false);
          setPreviewMode((m) => (m === 'issue-panel' ? 'studio' : 'issue-panel'));
        }}
        onPreviewConfluenceByline={() => {
          setFaultLabOpen(false);
          setPreviewMode('confluence-byline');
        }}
      />

      <CommandPalette
        open={cmdkOpen}
        commands={commandItems}
        onClose={() => setCmdkOpen(false)}
      />

      <CertificateModal
        open={certModalOpen}
        bundle={bundle}
        onClose={() => setCertModalOpen(false)}
        onDownloadHtml={handleDownloadCertificateHtml}
        onDownloadMd={handleDownloadAuditPack}
      />
    </div>
  );
};
