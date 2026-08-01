import type {
  ConversationState,
  ListingRecommendation,
  RelaxationOption,
} from "@/lib/agent/contracts";
import { ComparisonTable } from "./comparison-table";
import { ListingEvidence } from "./listing-evidence";
import { LivingBrief } from "./living-brief";
import { Shortlist } from "./shortlist";
import { TradeoffWorkshop } from "./tradeoff-workshop";
import { useLocale } from "./locale-context";

export type EvidenceView = "details" | "compare";

function ResultsEvidence({
  shortlist,
  selectedListing,
  compareIds,
  onSelectListing,
  onToggleCompare,
  onOpenCompare,
  onAsk,
  zh,
}: {
  shortlist: ListingRecommendation[];
  selectedListing: ListingRecommendation;
  compareIds: string[];
  onSelectListing: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
  onAsk: (listing: ListingRecommendation) => void;
  zh: boolean;
}) {
  return (
    <>
      <div className="decision-toolbar">
        <div className="decision-path" aria-label="Decision progress">
          <span>{zh ? "需求已理解" : "Brief understood"}</span>
          <span aria-hidden="true">→</span>
          <span>{zh ? `${shortlist.length} 个匹配` : `${shortlist.length} matches`}</span>
          <span aria-hidden="true">→</span>
          <strong>{zh ? "查看证据" : "Review evidence"}</strong>
        </div>
        <div className="compare-launch">
          <span>
            {compareIds.length === 0
              ? (zh ? "选择 2–3 个房源进行对比" : "Select 2–3 homes to compare")
              : compareIds.length === 1
                ? (zh ? "再选择 1 个房源" : "Select 1 more home")
                : (zh ? `已选择 ${compareIds.length} 个房源` : `${compareIds.length} homes selected`)}
          </span>
          <button type="button" onClick={onOpenCompare} disabled={compareIds.length < 2}>
            {zh ? "对比已选房源" : "Compare selected"}
          </button>
        </div>
      </div>
      <div className="results-workspace">
        <Shortlist
          listings={shortlist}
          selectedId={selectedListing.id}
          compareIds={compareIds}
          onSelect={onSelectListing}
          onToggleCompare={onToggleCompare}
        />
        <ListingEvidence
          listing={selectedListing}
          compared={compareIds.includes(selectedListing.id)}
          compareDisabled={!compareIds.includes(selectedListing.id) && compareIds.length >= 3}
          onToggleCompare={() => onToggleCompare(selectedListing.id)}
          onAsk={() => onAsk(selectedListing)}
        />
      </div>
    </>
  );
}

function EmptyEvidence() {
  const { locale } = useLocale();
  const zh = locale === "zh";

  return (
    <section className="empty-evidence" aria-labelledby="empty-evidence-heading">
      <div className="empty-evidence-copy">
        <p className="section-kicker">{zh ? "决策工作台" : "Decision workspace"}</p>
        <h2 id="empty-evidence-heading">{zh ? "随着需求逐渐清晰，证据会集中显示在这里。" : "Evidence will collect here as your brief takes shape."}</h2>
        <p>
          {zh ? "Homie 会搜索 500 条标准化的新加坡模拟房源。只有当核心需求足够清晰、可以筛选时，推荐结果才会出现。" : "Homie searches 500 normalized synthetic Singapore listings. Recommendations appear only after the core requirements are clear enough to filter."}
        </p>
      </div>
      <ol className="evidence-process">
        <li>
          <span>01</span>
          <div>
                <strong>{zh ? "需求" : "Brief"}</strong>
                <p>{zh ? "你说出的条件会持续显示，并且可以编辑。" : "Your stated constraints stay visible and editable."}</p>
          </div>
        </li>
        <li>
          <span>02</span>
          <div>
                <strong>{zh ? "匹配" : "Match"}</strong>
                <p>{zh ? "确定性搜索会根据需求为已提供房源排序。" : "Deterministic search ranks supplied listings against that brief."}</p>
          </div>
        </li>
        <li>
          <span>03</span>
          <div>
                <strong>{zh ? "确认" : "Verify"}</strong>
                <p>{zh ? "看房前，数据缺口和需要核实的字段会被明确标出。" : "Known gaps and questionable fields remain explicit before a viewing."}</p>
          </div>
        </li>
      </ol>
    </section>
  );
}

export function EvidenceSheet({
  state,
  shortlist,
  selectedListing,
  compareIds,
  view,
  relaxationOptions,
  disabled,
  onRemoveConstraint,
  onSelectListing,
  onToggleCompare,
  onOpenCompare,
  onCloseCompare,
  onAsk,
  onChooseTradeoff,
  onSelectTradeoffListing,
}: {
  state?: ConversationState;
  shortlist: ListingRecommendation[];
  selectedListing?: ListingRecommendation;
  compareIds: string[];
  view: EvidenceView;
  relaxationOptions: RelaxationOption[];
  disabled: boolean;
  onRemoveConstraint: (message: string) => void;
  onSelectListing: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
  onCloseCompare: () => void;
  onAsk: (listing: ListingRecommendation) => void;
  onChooseTradeoff: (option: RelaxationOption) => void;
  onSelectTradeoffListing: (listing: ListingRecommendation) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const comparedListings = compareIds
    .map((id) => shortlist.find((listing) => listing.id === id))
    .filter((listing): listing is ListingRecommendation => Boolean(listing));

  return (
    <section className="evidence-sheet" aria-label="Rental decision evidence">
      <LivingBrief
        state={state}
        disabled={disabled}
        onRemove={onRemoveConstraint}
      />

      {view === "compare" && comparedListings.length >= 2 ? (
        <ComparisonTable
          listings={comparedListings}
          onRemove={onToggleCompare}
          onSelect={(id) => {
            onSelectListing(id);
            onCloseCompare();
          }}
          onBack={onCloseCompare}
        />
      ) : relaxationOptions.length > 0 ? (
        <>
          <TradeoffWorkshop
            options={relaxationOptions}
            disabled={disabled}
            onChoose={onChooseTradeoff}
            onSelectListing={onSelectTradeoffListing}
          />
          {shortlist.length > 0 && selectedListing && (
            <ResultsEvidence
              shortlist={shortlist}
              selectedListing={selectedListing}
              compareIds={compareIds}
              onSelectListing={onSelectListing}
              onToggleCompare={onToggleCompare}
              onOpenCompare={onOpenCompare}
              onAsk={onAsk}
              zh={zh}
            />
          )}
        </>
      ) : shortlist.length && selectedListing ? (
        <>
          <div className="decision-toolbar">
            <div className="decision-path" aria-label="Decision progress">
              <span>{zh ? "需求已理解" : "Brief understood"}</span>
              <span aria-hidden="true">→</span>
              <span>{zh ? `${shortlist.length} 个匹配` : `${shortlist.length} matches`}</span>
              <span aria-hidden="true">→</span>
              <strong>{zh ? "查看证据" : "Review evidence"}</strong>
            </div>
            <div className="compare-launch">
              <span>
                {compareIds.length === 0
                  ? (zh ? "选择 2–3 个房源进行对比" : "Select 2–3 homes to compare")
                  : compareIds.length === 1
                    ? (zh ? "再选择 1 个房源" : "Select 1 more home")
                    : (zh ? `已选择 ${compareIds.length} 个房源` : `${compareIds.length} homes selected`)}
              </span>
              <button
                type="button"
                onClick={onOpenCompare}
                disabled={compareIds.length < 2}
              >
                {zh ? "对比已选房源" : "Compare selected"}
              </button>
            </div>
          </div>

          <div className="results-workspace">
            <Shortlist
              listings={shortlist}
              selectedId={selectedListing.id}
              compareIds={compareIds}
              onSelect={onSelectListing}
              onToggleCompare={onToggleCompare}
            />
            <ListingEvidence
              listing={selectedListing}
              compared={compareIds.includes(selectedListing.id)}
              compareDisabled={
                !compareIds.includes(selectedListing.id) && compareIds.length >= 3
              }
              onToggleCompare={() => onToggleCompare(selectedListing.id)}
              onAsk={() => onAsk(selectedListing)}
            />
          </div>
        </>
      ) : (
        <EmptyEvidence />
      )}
    </section>
  );
}
