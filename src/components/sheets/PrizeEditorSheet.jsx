import SheetFrame from '../ui/SheetFrame.jsx';
import { icons as I } from '../ui/icons.jsx';
import { COLORS, MAX_DRAW_RESULT_GROUPS, MAX_DRAW_WINNERS } from '../../lib/drawConfig.js';

export default function PrizeEditorSheet({ controller: c }) {
  return (
    <SheetFrame
      title="奖项设置"
      tone="coral"
      subtitle={`${c.normalizedPrizes.length} 个奖项 · ${c.totalSlots} 个名额`}
      icon={I.gift}
      onClose={() => c.setShowPrizeEditor(false)}
      className="v3-editor-sheet"
      initialFocusRef={c.firstPrizeNameRef}
      footer={(close) => (
        <button
          type="button"
          className="flow-sheet-primary v3-primary-action v3-prize-confirm-button"
          onClick={() => {
            if (c.confirmDrawSetup()) close(() => c.setShowDrawConfirm(true));
          }}
          disabled={!c.hasCandidates || !c.candidateSourceReady}
        >
          {I.check}
          <span>{!c.hasCandidates ? '载入候选后确认' : c.candidateSourceReady ? '确认奖项设置' : '载入当前来源后确认'}</span>
        </button>
      )}
    >
      {() => (
        <>
          <div className="v3-sheet-toolbar">
            <span>从上到下抽取</span>
            <button
              type="button"
              onClick={c.addPrize}
              disabled={c.prizes.length >= MAX_DRAW_RESULT_GROUPS}
              title={c.prizes.length >= MAX_DRAW_RESULT_GROUPS ? `最多 ${MAX_DRAW_RESULT_GROUPS} 个奖项` : undefined}
            >{I.plus} 添加奖项</button>
          </div>
          <div className="v3-prize-list">
            {c.prizes.map((prize, index) => (
              <section className="v3-prize-item" key={index}>
                <span className="v3-prize-number" style={{ '--prize-color': prize.color || COLORS[index % COLORS.length] }}>{index + 1}</span>
                <div>
                  <label>
                    <span>奖项名称</span>
                    <input
                      ref={index === 0 ? c.firstPrizeNameRef : null}
                      value={prize.name}
                      onChange={(event) => c.updatePrize(index, { name: event.target.value })}
                      name={`prizeName-${index}`}
                      placeholder="例如：一等奖"
                    />
                  </label>
                  <div className="v3-prize-footer">
                    <span>中奖人数</span>
                    <div className="v3-stepper">
                      <button
                        type="button"
                        aria-label={`减少第 ${index + 1} 个奖项名额`}
                        onClick={() => c.updatePrizeCount(index, Number(prize.count || 1) - 1)}
                        disabled={Number(prize.count || 1) <= 1}
                      >
                        {I.minus}
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={MAX_DRAW_WINNERS}
                        inputMode="numeric"
                        value={prize.count}
                        onChange={(event) => c.updatePrizeCount(index, event.target.value)}
                        onBlur={() => c.commitPrizeCount(index)}
                        aria-label={`第 ${index + 1} 个奖项中奖人数`}
                      />
                      <button
                        type="button"
                        aria-label={`增加第 ${index + 1} 个奖项名额`}
                        onClick={() => c.updatePrizeCount(index, Number(prize.count || 1) + 1)}
                        disabled={Number(prize.count || 1) >= MAX_DRAW_WINNERS}
                      >
                        {I.plus}
                      </button>
                    </div>
                    <button
                      className="v3-delete-prize"
                      type="button"
                      aria-label={`删除第 ${index + 1} 个奖项`}
                      onClick={() => c.removePrize(index)}
                      disabled={c.prizes.length <= 1}
                    >
                      {I.trash}
                    </button>
                  </div>
                </div>
              </section>
            ))}
          </div>
          <div className="v3-prize-confirm-summary">
            <span>{I.users}<small>可抽候选</small><strong>{c.eligibleUserCount.toLocaleString()} 人</strong></span>
            <span>{I.gift}<small>中奖名额</small><strong>{c.totalSlots} 人</strong></span>
          </div>
        </>
      )}
    </SheetFrame>
  );
}
