import { useLayoutEffect, useRef, useState } from 'react';
import CandidateAvatar from './CandidateAvatar.jsx';
import { icons as I } from './ui/icons.jsx';
import { friendlyProviderText } from '../lib/appCore.js';
import './CandidateList.css';

const PAGE_SIZE = 20;

export default function CandidateList({ candidates, evaluations, apiBase, onSelect }) {
  const [current, setCurrent] = useState(1);
  const listRef = useRef(null);
  const focusFirstRow = useRef(false);
  const pages = Math.ceil(candidates.length / PAGE_SIZE);
  const page = Math.min(current, pages);
  const offset = (page - 1) * PAGE_SIZE;

  useLayoutEffect(() => {
    setCurrent(1);
  }, [candidates]);

  useLayoutEffect(() => {
    if (focusFirstRow.current) {
      focusFirstRow.current = false;
      listRef.current?.firstElementChild?.focus();
    }
  }, [page]);

  function goToPage(next) {
    if (next === page || !Number.isInteger(next) || next < 1 || next > pages) return;
    focusFirstRow.current = true;
    setCurrent(next);
  }

  return (
    <>
      <div className="people-list" ref={listRef}>
        {candidates.slice(offset, offset + PAGE_SIZE).map((candidate, index) => {
          const entry = evaluations.get(candidate) || { candidate, eligible: true };
          const position = offset + index + 1;
          const nickname = String(candidate.screenName || '').trim();
          return (
            <button
              key={`${candidate.id || candidate.uid || candidate.screenName}-${position}`}
              type="button"
              onClick={() => onSelect(entry)}
            >
              <CandidateAvatar candidate={candidate} className="candidate-avatar-list" apiBase={apiBase} decorative />
              <span>
                <strong>{nickname && nickname !== String(candidate.uid) ? nickname : `候选用户 ${position}`}</strong>
                <small>{candidate.uid ? `UID ${candidate.uid}` : friendlyProviderText(candidate.source) || '候选名单'}</small>
              </span>
              <span className={entry.eligible ? 'status-badge' : 'status-badge is-excluded'}>
                {entry.eligible ? '可抽' : entry.reasonLabel}
              </span>
            </button>
          );
        })}
      </div>
      {pages > 1 && (
        <nav className="candidate-pagination" aria-label="候选名单分页">
          <button type="button" aria-label="上一页候选" disabled={page === 1} onClick={() => goToPage(page - 1)}>{I.chevron}</button>
          <form onSubmit={(event) => {
            event.preventDefault();
            goToPage(event.currentTarget.elements.page.valueAsNumber);
          }}>
            <input key={page} name="page" type="number" inputMode="numeric" enterKeyHint="go" min="1" max={pages}
              defaultValue={page} required aria-label="候选名单页码" />
            <span>/ {pages.toLocaleString()} 页</span>
            <button type="submit">跳转</button>
          </form>
          <button type="button" aria-label="下一页候选" disabled={page === pages} onClick={() => goToPage(page + 1)}>{I.chevron}</button>
        </nav>
      )}
    </>
  );
}
