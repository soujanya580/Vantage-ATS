'use client';

import { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Download,
  Eye,
  Filter,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ALL_DEPARTMENTS,
  ALL_LOCATIONS,
  ALL_WORK_MODES,
  HIRING_COMPANIES,
} from '../data/companies';
import { downloadJdPdf } from '../lib/pdfExport';
import {
  CompanyInfo,
  CompanyMatchResult,
  JobDescription,
  ParsedResume,
  WorkMode,
} from '../types/ats';
import { CompanyLogo } from './CompanyLogo';
import { JdPreviewDrawer } from './JdPreviewDrawer';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

interface MyMatchesPageProps {
  resume: ParsedResume | null;
  matches: CompanyMatchResult[];
  aiOverallSummary: string | null;
  loadingAiReasons: boolean;
  appliedKeys: Set<string>;
  onApply: (company: CompanyInfo, jd: JobDescription, matchScore: number) => void;
  onTriggerUploadResume: () => void;
  onNotifyToast?: (msg: string) => void;
}

type SortKey = 'score_desc' | 'company_asc' | 'role_asc';

export function MyMatchesPage({
  resume,
  matches,
  aiOverallSummary,
  loadingAiReasons,
  appliedKeys,
  onApply,
  onTriggerUploadResume,
  onNotifyToast,
}: MyMatchesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [workModeFilter, setWorkModeFilter] = useState<'All' | WorkMode>('All');
  const [minScore, setMinScore] = useState(0);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('score_desc');
  const [drawerTarget, setDrawerTarget] = useState<{
    company: CompanyInfo;
    jd: JobDescription;
    match: CompanyMatchResult;
  } | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const resumeKeywordSet = useMemo(
    () =>
      new Set([...(resume?.skills || []), ...(resume?.keywords || [])].map((s) => s.toLowerCase())),
    [resume?.keywords, resume?.skills]
  );

  // Best-fit companies: top 3 unique companies ranked by highest-scoring role
  const bestFitCompanies = useMemo(() => {
    const byCompany = new Map<string, CompanyMatchResult>();
    for (const m of matches) {
      const prev = byCompany.get(m.company.id);
      if (!prev || m.score > prev.score) {
        byCompany.set(m.company.id, m);
      }
    }
    return Array.from(byCompany.values())
      .sort((a, b) => b.score - a.score || a.company.name.localeCompare(b.company.name))
      .slice(0, 3);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = matches.filter((m) => {
      if (companyFilter !== 'All' && m.company.id !== companyFilter) return false;
      if (departmentFilter !== 'All' && m.bestJd.department !== departmentFilter) return false;
      if (locationFilter !== 'All' && m.bestJd.location !== locationFilter) return false;
      if (workModeFilter !== 'All' && (m.bestJd.workMode || 'Hybrid') !== workModeFilter)
        return false;
      if (m.score < minScore) return false;
      if (matchedOnly && !m.matched) return false;
      if (q) {
        const hit =
          m.company.name.toLowerCase().includes(q) ||
          m.bestJd.title.toLowerCase().includes(q) ||
          m.bestJd.department.toLowerCase().includes(q) ||
          m.matchedSkills.some((s) => s.toLowerCase().includes(q)) ||
          m.missingSkills.some((s) => s.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'company_asc') {
        return a.company.name.localeCompare(b.company.name) || b.score - a.score;
      }
      if (sortBy === 'role_asc') {
        return a.bestJd.title.localeCompare(b.bestJd.title) || b.score - a.score;
      }
      return (
        b.score - a.score ||
        a.company.name.localeCompare(b.company.name) ||
        a.bestJd.title.localeCompare(b.bestJd.title)
      );
    });
    return list;
  }, [
    companyFilter,
    departmentFilter,
    locationFilter,
    matchedOnly,
    matches,
    minScore,
    searchQuery,
    sortBy,
    workModeFilter,
  ]);

  const handleDownloadPdf = (company: CompanyInfo, jd: JobDescription) => {
    const key = `${company.id}::${jd.id}`;
    setDownloadingKey(key);
    try {
      downloadJdPdf(company, jd);
      onNotifyToast?.(`Downloaded JD PDF for ${company.name} — ${jd.title}.`);
    } finally {
      window.setTimeout(() => setDownloadingKey(null), 350);
    }
  };

  if (!resume) {
    return (
      <Card className="p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center mx-auto text-primary">
          <Sparkles className="w-6 h-6" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h1 className="text-xl font-bold text-foreground">
            My matches across 10 hiring companies
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Upload your real resume to score your fit across all open roles at TSIT Digital, Ofofo, Zoho, Infosys, Capgemini, Flipkart, Wipro, Bosch, Cognizant, and Clayworks — including skill-gap learning paths.
          </p>
        </div>
        <Button
          type="button"
          onClick={onTriggerUploadResume}
          className="rounded-xl bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-xs font-semibold text-[#042f2e]"
        >
          <Upload className="w-4 h-4" />
          Upload resume
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <Card className="bg-card/95">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-foreground">
                My matches ({matches.length} roles across 10 companies)
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Scored strictly against your real parsed resume skills, years of experience, and role alignment. Click any row to inspect the full JD and suggested learning path.
              </p>
            </div>
            {loadingAiReasons && (
              <Badge variant="default">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Enriching AI reasons...
              </Badge>
            )}
          </div>

          {aiOverallSummary && (
            <p className="text-xs text-slate-200 bg-background/75 border border-border rounded-xl p-3.5 leading-relaxed">
              <strong className="text-primary">Overall AI Summary:</strong> {aiOverallSummary}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Best Fit Companies (Top 3) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground">Best fit companies</h2>
          <span className="text-xs text-muted-foreground">
            Top 3 employers by highest role match
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {bestFitCompanies.map((item, idx) => (
            <Card
              key={item.company.id}
              className="hover:border-primary/60 p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyLogo company={item.company} size="md" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-primary">
                        #{idx + 1} Best Fit
                      </div>
                      <h3 className="text-sm font-bold text-foreground truncate">
                        {item.company.name}
                      </h3>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-lg font-mono font-bold tabular-nums ${
                        item.matched ? 'text-emerald-300' : 'text-primary'
                      }`}
                    >
                      {item.score}%
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      Min {item.bestJd.minMatchScore}%
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-foreground">{item.bestJd.title}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {item.bestJd.department} · {item.bestJd.location} ·{' '}
                    {item.bestJd.workMode || 'Hybrid'}
                  </div>
                </div>

                <div className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                  {item.aiReason ||
                    `${item.matchedSkills.length}/${item.bestJd.requiredSkills.length} required skills matched.`}
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setDrawerTarget({ company: item.company, jd: item.bestJd, match: item })
                }
                className="w-full"
              >
                <Eye className="w-3.5 h-3.5 text-primary" />
                Preview JD &amp; Learning Path
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* Filters & Full Table */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-sm flex items-center gap-2">
              <Filter className="w-4 h-4 text-primary" />
              All Open Role Matches ({filteredMatches.length} of {matches.length})
            </CardTitle>
            <CardDescription className="mt-0.5">
              Filter by company, department, location, work mode, or minimum fit score.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => {
              setSearchQuery('');
              setCompanyFilter('All');
              setDepartmentFilter('All');
              setLocationFilter('All');
              setWorkModeFilter('All');
              setMinScore(0);
              setMatchedOnly(false);
              setSortBy('score_desc');
            }}
          >
            Reset filters
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search role, company, or skill..."
                className="pl-9 text-xs"
              />
            </div>

            <select
              aria-label="Filter by company"
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="h-9 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
            >
              <option value="All">All companies (10)</option>
              {HIRING_COMPANIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.jds.length} roles)
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="h-9 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
            >
              <option value="All">All departments</option>
              {ALL_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort matches"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="h-9 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
            >
              <option value="score_desc">Sort: Score high-low</option>
              <option value="company_asc">Sort: Company (A-Z)</option>
              <option value="role_asc">Sort: Role (A-Z)</option>
            </select>

            <select
              aria-label="Filter by location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-9 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
            >
              <option value="All">All locations</option>
              {ALL_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by work mode"
              value={workModeFilter}
              onChange={(e) => setWorkModeFilter(e.target.value as 'All' | WorkMode)}
              className="h-9 rounded-lg bg-background border border-border px-3 text-xs text-foreground"
            >
              <option value="All">All work modes</option>
              {ALL_WORK_MODES.map((wm) => (
                <option key={wm} value={wm}>
                  {wm}
                </option>
              ))}
            </select>

            <div className="bg-background border border-border rounded-lg px-3 py-1.5 flex items-center justify-between gap-2 h-9">
              <span className="text-muted-foreground whitespace-nowrap">Min score:</span>
              <input
                type="range"
                min={0}
                max={95}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="flex-1 accent-[#14b8a6]"
              />
              <span className="font-mono tabular-nums text-foreground font-semibold w-8 text-right">
                {minScore}%
              </span>
            </div>

            <label className="bg-background border border-border rounded-lg px-3 h-9 flex items-center gap-2 text-slate-200 cursor-pointer select-none">
              <Checkbox
                checked={matchedOnly}
                onCheckedChange={(checked) => setMatchedOnly(Boolean(checked))}
              />
              <span>Matched only (meets threshold)</span>
            </label>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="border border-dashed border-border rounded-xl p-8 text-center text-xs text-muted-foreground">
              No roles match your active filter criteria. Reset filters to view all {matches.length}{' '}
              roles.
            </div>
          ) : (
            <div className="border border-border rounded-xl overflow-hidden">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow>
                    <TableHead>Company &amp; Role</TableHead>
                    <TableHead>Department &amp; Location</TableHead>
                    <TableHead>Score / Threshold</TableHead>
                    <TableHead>Matched &amp; Missing Skills</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMatches.map((m) => {
                    const key = `${m.company.id}::${m.bestJd.id}`;
                    const threshold = m.bestJd.minMatchScore ?? m.company.minMatchScore;
                    const alreadyApplied = appliedKeys.has(key);
                    const isPdfLoading = downloadingKey === key;

                    return (
                      <TableRow
                        key={key}
                        onClick={() =>
                          setDrawerTarget({ company: m.company, jd: m.bestJd, match: m })
                        }
                        className="align-top cursor-pointer"
                      >
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <CompanyLogo company={m.company} size="sm" />
                            <div>
                              <div className="text-[11px] font-semibold text-primary">
                                {m.company.name}
                              </div>
                              <div className="font-semibold text-foreground">{m.bestJd.title}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {m.bestJd.experienceRange} · {m.bestJd.employmentType}
                              </div>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="font-medium text-foreground">{m.bestJd.department}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-primary" />
                            {m.bestJd.location} · {m.bestJd.workMode || 'Hybrid'}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <div className="font-mono tabular-nums font-bold text-primary">
                            {m.score}%
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            Min: {threshold}%
                          </div>
                          <Badge
                            variant={m.matched ? 'success' : 'warning'}
                            className="mt-1 text-[10px]"
                          >
                            {m.matched ? 'Matched' : 'Skill gap'}
                          </Badge>
                        </TableCell>

                        <TableCell className="space-y-1.5 min-w-[200px]">
                          <div className="flex flex-wrap gap-1">
                            {m.matchedSkills.length > 0 ? (
                              m.matchedSkills.map((sk) => {
                                const exactHit = resumeKeywordSet.has(sk.toLowerCase());
                                return (
                                  <Badge
                                    key={sk}
                                    variant={exactHit ? 'success' : 'secondary'}
                                    className="text-[11px]"
                                  >
                                    {sk}
                                  </Badge>
                                );
                              })
                            ) : (
                              <span className="text-muted-foreground">No matched skills</span>
                            )}
                          </div>
                          {m.missingSkills.length > 0 && (
                            <div className="text-[11px] text-muted-foreground">
                              Missing: {m.missingSkills.join(', ')}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="text-slate-300 max-w-xs leading-relaxed">
                          {m.aiReason ||
                            `${m.matchedSkills.length}/${m.bestJd.requiredSkills.length} required skills matched; ${m.yearsScore}% experience fit.`}
                        </TableCell>

                        <TableCell
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setDrawerTarget({ company: m.company, jd: m.bestJd, match: m })
                              }
                            >
                              <Eye className="w-3.5 h-3.5 text-primary" />
                              JD
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isPdfLoading}
                              onClick={() => handleDownloadPdf(m.company, m.bestJd)}
                              title="Download JD PDF"
                              aria-label={`Download ${m.company.name} ${m.bestJd.title} JD PDF`}
                            >
                              {isPdfLoading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                              ) : (
                                <Download className="w-3.5 h-3.5 text-primary" />
                              )}
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              disabled={alreadyApplied}
                              onClick={() => onApply(m.company, m.bestJd, m.score)}
                              className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                            >
                              {alreadyApplied ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Applied
                                </>
                              ) : (
                                <>
                                  <Briefcase className="w-3.5 h-3.5" />
                                  Apply
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {drawerTarget && (
        <JdPreviewDrawer
          company={drawerTarget.company}
          jd={drawerTarget.jd}
          resume={resume}
          match={drawerTarget.match}
          alreadyApplied={appliedKeys.has(`${drawerTarget.company.id}::${drawerTarget.jd.id}`)}
          onClose={() => setDrawerTarget(null)}
          onApply={onApply}
          onTriggerUploadResume={onTriggerUploadResume}
          onNotifyToast={onNotifyToast}
        />
      )}
    </div>
  );
}
