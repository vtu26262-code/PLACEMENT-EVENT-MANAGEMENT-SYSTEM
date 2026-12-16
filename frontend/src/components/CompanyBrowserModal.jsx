import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ExternalLink,
  Globe,
  Home,
  Lock,
  Newspaper,
  RotateCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import api from '../services/api';

const PRESET_TABS = [
  { id: 'all', label: 'All', suffix: '' },
  { id: 'news', label: 'Google News', suffix: '' },
  { id: 'careers', label: 'Careers & Hiring', suffix: 'careers recruitment process' },
  { id: 'interview', label: 'Interview Prep', suffix: 'interview questions placement' },
  { id: 'reviews', label: 'Reviews & CTC', suffix: 'salary reviews ambitionbox' },
];

export default function CompanyBrowserModal({
  open,
  companyName = '',
  jobRole = '',
  placement = null,
  onClose,
  onApplySummary,
}) {
  const baseCompany = String(companyName || placement?.company_name || '').trim();
  const baseRole = String(jobRole || placement?.job_role || '').trim();

  const [omnibox, setOmnibox] = useState(baseCompany);
  const [activeTab, setActiveTab] = useState('all');
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const runSearch = async (queryText, { tab = activeTab, pushHistory = true } = {}) => {
    const clean = String(queryText || '').trim();
    if (!clean) {
      setData(null);
      setError('');
      return;
    }

    setOmnibox(clean);
    setActiveTab(tab);
    setLoading(true);
    setError('');
    setCopiedSummary(false);

    if (pushHistory) {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const next = [...sliced, { query: clean, tab }];
        setHistoryIdx(next.length - 1);
        return next;
      });
    }

    try {
      const res = await api.get('/placements/company-research', {
        params: { q: clean, role: baseRole },
      });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to fetch Google company details right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const initial = baseCompany || 'Tata Consultancy Services';
    setHistory([]);
    setHistoryIdx(-1);
    setActiveTab('all');
    runSearch(initial, { tab: 'all', pushHistory: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, baseCompany, baseRole]);

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(omnibox, { tab: 'all', pushHistory: true });
  };

  const handleTabSwitch = (tabItem) => {
    const subject = baseCompany || omnibox || 'Veltech placement';
    const nextQuery = tabItem.suffix ? `${subject} ${tabItem.suffix}` : subject;
    if (tabItem.id === 'news' && data?.query === subject) {
      setActiveTab('news');
      return;
    }
    runSearch(nextQuery, { tab: tabItem.id, pushHistory: true });
  };

  const goBack = () => {
    if (historyIdx <= 0) return;
    const targetIdx = historyIdx - 1;
    const entry = history[targetIdx];
    setHistoryIdx(targetIdx);
    runSearch(entry.query, { tab: entry.tab, pushHistory: false });
  };

  const goForward = () => {
    if (historyIdx >= history.length - 1) return;
    const targetIdx = historyIdx + 1;
    const entry = history[targetIdx];
    setHistoryIdx(targetIdx);
    runSearch(entry.query, { tab: entry.tab, pushHistory: false });
  };

  const filteredResults = useMemo(() => {
    if (!data?.results) return [];
    if (activeTab === 'news') {
      return (data.news || []).map((n) => ({
        title: n.title,
        url: n.link,
        displayUrl: `${n.source} • ${n.pubDate ? new Date(n.pubDate).toLocaleDateString() : 'Recent'}`,
        snippet: n.snippet || `Google News update from ${n.source}.`,
        category: 'News',
      }));
    }
    if (activeTab === 'careers') {
      return data.results.filter((r) => ['Careers', 'Google Search', 'Network'].includes(r.category));
    }
    if (activeTab === 'interview') {
      return data.results.filter((r) => ['Interview Prep', 'Google Search', 'Reference'].includes(r.category));
    }
    if (activeTab === 'reviews') {
      return data.results.filter((r) => ['Reviews', 'Google Search', 'Reference'].includes(r.category));
    }
    return data.results;
  }, [data, activeTab]);

  if (!open) return null;

  const panel = data?.knowledgePanel;
  const externalGoogleUrl =
    data?.quickLinks?.googleSearch || `https://www.google.com/search?q=${encodeURIComponent(omnibox || baseCompany)}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="chrome-browser-shell" onClick={(e) => e.stopPropagation()}>
        {/* Chrome Top Tab Strip */}
        <div className="chrome-tab-strip">
          <div className="chrome-window-dots" aria-hidden="true">
            <span className="chrome-dot chrome-dot-red" />
            <span className="chrome-dot chrome-dot-amber" />
            <span className="chrome-dot chrome-dot-green" />
          </div>

          <div className="chrome-tab-active">
            <Globe size={13} style={{ color: '#2563eb', flexShrink: 0 }} />
            <span className="chrome-tab-title">
              {omnibox || baseCompany || 'Google Search'} — Chrome Portal Browser
            </span>
          </div>

          <button
            type="button"
            className="chrome-close-btn"
            onClick={onClose}
            aria-label="Close in-portal Chrome browser"
          >
            <X size={16} />
          </button>
        </div>

        {/* Chrome Navigation + Omnibox */}
        <form className="chrome-toolbar" onSubmit={handleSubmit}>
          <div className="chrome-nav-group">
            <button
              type="button"
              className="chrome-nav-btn"
              onClick={goBack}
              disabled={historyIdx <= 0}
              title="Back"
            >
              <ArrowLeft size={15} />
            </button>
            <button
              type="button"
              className="chrome-nav-btn"
              onClick={goForward}
              disabled={historyIdx >= history.length - 1}
              title="Forward"
            >
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="chrome-nav-btn"
              onClick={() => runSearch(omnibox, { tab: activeTab, pushHistory: false })}
              title="Reload search"
            >
              <RotateCw size={14} className={loading ? 'spin-icon' : ''} />
            </button>
            <button
              type="button"
              className="chrome-nav-btn"
              onClick={() => runSearch(baseCompany || 'Tata Consultancy Services', { tab: 'all', pushHistory: true })}
              title="Company Home"
            >
              <Home size={14} />
            </button>
          </div>

          <div className="chrome-omnibox">
            <Lock size={13} style={{ color: '#16a34a', flexShrink: 0 }} />
            <span className="chrome-omnibox-prefix">google.com/search?q=</span>
            <input
              type="text"
              className="chrome-omnibox-input"
              value={omnibox}
              onChange={(e) => setOmnibox(e.target.value)}
              placeholder="Type any company name or search query..."
              aria-label="In-portal Google search bar"
            />
            <button type="submit" className="chrome-go-btn">
              <Search size={14} /> Search
            </button>
          </div>

          <a
            href={externalGoogleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
            style={{ whiteSpace: 'nowrap' }}
          >
            <ExternalLink size={14} /> Open in Chrome
          </a>
        </form>

        {/* Drive Context + Filter Bar */}
        <div className="chrome-subbar">
          <div className="chrome-google-wordmark" aria-hidden="true">
            <span style={{ color: '#4285F4' }}>G</span>
            <span style={{ color: '#EA4335' }}>o</span>
            <span style={{ color: '#FBBC05' }}>o</span>
            <span style={{ color: '#4285F4' }}>g</span>
            <span style={{ color: '#34A853' }}>l</span>
            <span style={{ color: '#EA4335' }}>e</span>
          </div>

          <div className="chrome-tabs-row">
            {PRESET_TABS.map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                className={`chrome-filter-pill ${activeTab === tabItem.id ? 'active' : ''}`}
                onClick={() => handleTabSwitch(tabItem)}
              >
                {tabItem.id === 'news' && <Newspaper size={13} />}
                {tabItem.label}
              </button>
            ))}
          </div>

          {onApplySummary && panel?.summary && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onApplySummary(panel.summary);
                setCopiedSummary(true);
              }}
            >
              {copiedSummary ? <Check size={14} /> : <Sparkles size={14} />}
              {copiedSummary ? 'Added to Drive Form' : 'Use Overview in Drive'}
            </button>
          )}
        </div>

        {(placement || baseRole) && (
          <div className="chrome-drive-banner">
            <Building2 size={15} />
            <span>
              <strong>Placement Drive:</strong> {baseCompany || placement?.company_name}
              {baseRole ? ` — ${baseRole}` : ''}
              {placement?.package_lpa ? ` • ${placement.package_lpa}` : ''}
              {placement?.required_cgpa ? ` • Min CGPA ${placement.required_cgpa}` : ''}
            </span>
          </div>
        )}

        {/* Viewport Body */}
        <div className="chrome-viewport">
          {error && <div className="alert alert-error">{error}</div>}

          {loading ? (
            <div className="chrome-loading-box">
              <RotateCw size={22} className="spin-icon" />
              <div>
                Searching Google News, company knowledge base, careers, and interview insights for{' '}
                <strong>{omnibox}</strong>...
              </div>
            </div>
          ) : data ? (
            <div className="chrome-results-grid">
              {/* Left Column: Google Search Results */}
              <div className="chrome-results-main">
                <div className="chrome-result-stats">
                  Showing {filteredResults.length} live company &amp; web results for{' '}
                  <strong>"{data.query}"</strong> ({((data.elapsedMs || 420) / 1000).toFixed(2)} seconds)
                </div>

                {filteredResults.length === 0 ? (
                  <div className="chrome-empty-box">
                    No matching items under this filter. Switch to <strong>All</strong> or click{' '}
                    <strong>Open in Chrome</strong> above to view full Google results.
                  </div>
                ) : (
                  filteredResults.map((item, idx) => (
                    <div key={`${item.url}-${idx}`} className="chrome-result-card">
                      <div className="chrome-result-meta">
                        <span className="chrome-result-url">{item.displayUrl}</span>
                        {item.category && <span className="chrome-result-tag">{item.category}</span>}
                      </div>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="chrome-result-title"
                      >
                        {item.title} <ExternalLink size={13} style={{ display: 'inline', verticalAlign: 'middle' }} />
                      </a>
                      {item.snippet && <p className="chrome-result-snippet">{item.snippet}</p>}
                    </div>
                  ))
                )}
              </div>

              {/* Right Column: Google Knowledge Panel */}
              <aside className="chrome-knowledge-panel">
                <div className="chrome-kp-header">
                  {panel?.image && (
                    <img
                      src={panel.image}
                      alt={panel.title}
                      className="chrome-kp-logo"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                  <div>
                    <h3 className="chrome-kp-title">{panel?.title || data.query}</h3>
                    <div className="chrome-kp-subtitle">{panel?.subtitle || 'Company Overview'}</div>
                  </div>
                </div>

                {panel?.officialWebsite && (
                  <a
                    href={panel.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <Globe size={14} /> Official Site ({panel.domain || 'Visit'})
                  </a>
                )}

                <p className="chrome-kp-summary">{panel?.summary}</p>

                {panel?.facts?.length > 0 && (
                  <div className="chrome-kp-facts">
                    {panel.facts.map((fact) => (
                      <div key={fact.label} className="chrome-kp-fact-row">
                        <span className="chrome-kp-fact-label">{fact.label}</span>
                        <span className="chrome-kp-fact-val">{fact.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="chrome-kp-actions">
                  <div className="chrome-kp-actions-title">Quick Google Lookups</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {data.quickLinks?.careers && (
                      <a href={data.quickLinks.careers} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                        Careers <ExternalLink size={12} />
                      </a>
                    )}
                    {data.quickLinks?.interviewPrep && (
                      <a href={data.quickLinks.interviewPrep} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                        Interviews <ExternalLink size={12} />
                      </a>
                    )}
                    {data.quickLinks?.reviews && (
                      <a href={data.quickLinks.reviews} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                        Reviews &amp; CTC <ExternalLink size={12} />
                      </a>
                    )}
                    {data.quickLinks?.googleNews && (
                      <a href={data.quickLinks.googleNews} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                        News <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              </aside>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
