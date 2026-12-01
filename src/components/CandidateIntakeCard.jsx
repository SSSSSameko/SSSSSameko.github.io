import { icons as I } from './ui/icons.jsx';

function cardContent(state, progress, error, emptyConfirmed) {
  switch (state) {
    case 'loading': {
      const percent = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      return [percent + '%', progress?.message || '正在读取可见转发'];
    }
    case 'checked-empty':
      return emptyConfirmed
        ? ['暂无转发', '微博显示 0 条转发']
        : ['本次未载入转发', '可重新载入或手动导入名单'];
    case 'error':
      return ['载入失败', error];
    case 'link-ready':
      return ['准备载入', '请核对下方的微博链接'];
    default:
      return ['微博转发名单', '载入这条微博下可见的转发用户'];
  }
}

export default function CandidateIntakeCard({ state, progress, error, emptyConfirmed, prizeCount, slots }) {
  const [title, detail] = cardContent(state, progress, error, emptyConfirmed);
  return (
    <div className="v3-intake-deck-frame">
      <div className="candidate-deck v3-intake-deck">
        <div className="candidate-pass pass-under pass-coral" aria-hidden="true" />
        <div className="candidate-pass pass-under pass-blue" aria-hidden="true" />
        <article className="candidate-pass pass-main">
          <header><span>本轮抽奖</span>{I.gift}</header>
          <div className="pass-identity">
            <span className="pass-avatar v3-intake-symbol" aria-hidden="true">{I.users}</span>
            <span><strong>{title}</strong><em>{detail}</em></span>
          </div>
          <footer>
            <span><small>奖项</small><strong>{prizeCount} 项</strong></span>
            <span><small>中奖名额</small><strong>{slots} 人</strong></span>
          </footer>
        </article>
      </div>
    </div>
  );
}
