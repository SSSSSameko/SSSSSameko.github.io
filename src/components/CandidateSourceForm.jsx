import {
  ChevronRight,
  Download,
  Link2,
  RefreshCw,
  Upload,
  Users,
} from 'lucide-react';

const SOURCE_OPTIONS = [
  { value: 'mobile', label: '微博链接' },
  { value: 'manual', label: '手动名单' },
  { value: 'official', label: '官方接口' },
];

const ICONS = {
  link: <Link2 className="icon-18" strokeWidth={1.8} />,
  refresh: <RefreshCw className="icon-16" strokeWidth={1.8} />,
  upload: <Upload className="icon-16" strokeWidth={1.8} />,
  download: <Download className="icon-16" strokeWidth={1.8} />,
  users: <Users className="icon-18" strokeWidth={1.5} />,
  chevron: <ChevronRight className="icon-16" strokeWidth={1.8} />,
};

function SourceSelector({ source, onChange }) {
  const segmentIndex = Math.max(
    0,
    SOURCE_OPTIONS.findIndex((option) => option.value === source),
  );

  return (
    <div
      className="segmented-control v3-source-control"
      role="group"
      aria-label="候选来源"
      style={{ '--segment-index': segmentIndex }}
    >
      <span className="segmented-highlight" aria-hidden="true" />
      {SOURCE_OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className={source === value ? 'is-active' : ''}
          aria-pressed={source === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SheetCallout({ tone, icon, title, detail }) {
  return (
    <div className="v3-sheet-callout">
      <span className={`row-icon ${tone}`}>{icon}</span>
      <div><strong>{title}</strong><small>{detail}</small></div>
    </div>
  );
}

function MobileSourceFields({ controller: c, sheet }) {
  return (
    <form
      className={`v3-source-form${sheet ? ' v3-sheet-source-form' : ''}`}
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        c.pasteAndLoadCandidates();
      }}
    >
      {sheet && (
        <SheetCallout
          tone="blue"
          icon={ICONS.link}
          title="微博链接载入"
          detail="粘贴微博正文链接后载入转发名单"
        />
      )}
      <label className="v3-link-field">
        <span className="sr-only">微博链接、mid 或 bid</span>
        <input
          ref={sheet ? c.sourceSheetStatusInputRef : c.candidateStatusInputRef}
          value={c.statusUrl}
          onChange={(event) => c.updateStatusInput(event.target.value)}
          name={sheet ? 'sourceSheetStatusUrl' : 'candidateStatusUrl'}
          inputMode="url"
          enterKeyHint="go"
          autoComplete="off"
          placeholder="微博正文链接、mid 或 bid"
        />
      </label>

      {sheet ? (
        <button
          className="v3-pearl-action v3-primary-action link-load-action"
          type="submit"
          disabled={c.isLoading}
        >
          <span className="v3-pearl-icon">{c.isLoading ? ICONS.refresh : ICONS.link}</span>
          <span className="v3-pearl-copy">
            <strong>{c.isLoading ? '正在载入候选' : c.statusUrl.trim() ? '载入候选' : '粘贴链接并载入'}</strong>
          </span>
          <span className="v3-pearl-arrow">{ICONS.chevron}</span>
        </button>
      ) : (
        <button
          className="v3-solid-action v3-primary-action link-load-action"
          type="submit"
          disabled={c.isLoading}
        >
          {c.isLoading ? ICONS.refresh : ICONS.link}
          {c.isLoading ? '正在载入' : c.statusUrl.trim() ? '载入候选' : '粘贴并载入'}
        </button>
      )}

    </form>
  );
}

function ManualSourceFields({ controller: c, sheet }) {
  const helpId = sheet ? 'sheet-manual-candidates-help' : 'manual-candidates-help';
  const busy = c.isLoading || c.isDrawing;
  const draftUnchanged = c.candidateSourceReady && !c.manualFileName;
  const canReplace = !busy && Boolean(c.manualInput.trim()) && !draftUnchanged;
  return (
    <div className={`v3-source-form${sheet ? ' v3-sheet-source-form' : ''}`}>
      {sheet && (
        <SheetCallout
          tone="coral"
          icon={ICONS.users}
          title="手动名单"
          detail="每行一个昵称，也可导入带表头的 CSV、TSV 或 JSON"
        />
      )}
      <textarea
        className="v3-textarea v3-list-input"
        value={c.manualInput}
        onChange={(event) => c.updateManualInput(event.target.value)}
        name={sheet ? 'sourceSheetManualCandidates' : 'manualCandidateInput'}
        autoComplete="off"
        aria-label={sheet ? '弹窗手动候选名单' : '手动候选名单'}
        aria-describedby={helpId}
        placeholder="每行一个昵称，或粘贴带表头的 CSV"
      />
      <div className="v3-action-row">
        <label className="v3-file-action">
          {ICONS.upload}
          <span>选择文件</span>
          <input
            type="file"
            accept=".csv,.txt,.tsv,.json,text/csv,text/plain,application/json"
            disabled={busy}
            onChange={c.importCandidateFile}
          />
        </label>
        <button type="button" className="v3-primary-action" disabled={!canReplace} onClick={() => c.safeLoadCandidates({ jumpAfterLoad: false })}>替换名单</button>
        <button type="button" disabled={!canReplace} onClick={c.addManualNames}>追加</button>
      </div>
      <p id={helpId} className="manual-import-help" role="status">
        {c.manualFileName
          ? `已读取 ${c.manualFileName}。请选择替换名单或追加。`
          : '支持 CSV、TSV、TXT 和 JSON，最大 5 MB。'}
      </p>
    </div>
  );
}

function OfficialSourceFields({ controller: c, sheet }) {
  function loadCandidates(event) {
    event.preventDefault();
    if (!c.isLoading) c.safeLoadCandidates({
      jumpAfterLoad: false,
      forceRefresh: c.shouldForceCandidateRefresh(c.statusUrl),
    });
  }

  return (
    <form className={`v3-source-form${sheet ? ' v3-sheet-source-form' : ''}`} method="post" onSubmit={loadCandidates}>
      <label className="v3-link-field">
        <span className="sr-only">微博链接、mid 或 bid</span>
        <input
          value={c.statusUrl}
          onChange={(event) => c.updateStatusInput(event.target.value)}
          name={sheet ? 'sourceSheetOfficialStatusUrl' : 'officialStatusUrl'}
          inputMode="url"
          autoComplete="off"
          placeholder="微博正文链接、mid 或 bid"
        />
      </label>
      <label className="v3-link-field">
        <span className="sr-only">官方访问令牌</span>
        <input
          value={c.accessToken}
          onChange={(event) => c.setAccessToken(event.target.value)}
          name={sheet ? 'sourceSheetAccessToken' : 'accessToken'}
          type="password"
          enterKeyHint="go"
          autoComplete="off"
          spellCheck="false"
          placeholder="输入官方访问令牌"
        />
      </label>
      <p className="v3-credential-notice">
        访问令牌会发送至本应用服务器，仅用于当前任务。请使用微博官方授权获得的令牌。
        <button type="button" onClick={() => c.openLegalDocument('privacy')}>查看隐私政策</button>
      </p>

      {sheet ? (
        <button
          className="v3-pearl-action v3-primary-action"
          type="submit"
          disabled={c.isLoading}
        >
          <span className="v3-pearl-icon">{c.isLoading ? ICONS.refresh : ICONS.download}</span>
          <span className="v3-pearl-copy">
            <strong>{c.isLoading ? '正在载入候选' : '通过官方接口载入'}</strong>
          </span>
          <span className="v3-pearl-arrow">{ICONS.chevron}</span>
        </button>
      ) : (
        <button
          className="v3-solid-action v3-primary-action"
          type="submit"
          disabled={c.isLoading}
        >
          {ICONS.download}
          通过官方接口载入
        </button>
      )}
    </form>
  );
}

export default function CandidateSourceForm({ controller: c, variant = 'page' }) {
  const sheet = variant === 'sheet';
  const changeSource = (nextSource) => {
    if (nextSource === c.source || !c.setSource(nextSource)) return;
    c.clearResult(sheet ? undefined : '候选来源已更新，请重新开奖。');
  };

  return (
    <>
      <SourceSelector source={c.source} onChange={changeSource} />
      {c.source === 'mobile' && <MobileSourceFields controller={c} sheet={sheet} />}
      {c.source === 'manual' && <ManualSourceFields controller={c} sheet={sheet} />}
      {c.source === 'official' && <OfficialSourceFields controller={c} sheet={sheet} />}
    </>
  );
}
