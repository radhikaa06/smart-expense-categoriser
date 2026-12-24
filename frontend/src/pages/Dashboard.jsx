import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesColumn,
  CloudUpload,
  Lightbulb,
  PiggyBank,
  Plus,
  Target,
  TrendingDown,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../AppContext.js';
import BudgetStatus, { budgetTone } from '../components/BudgetStatus.jsx';
import CategoryIcon from '../components/CategoryIcon.jsx';
import { CategoryBars, EXPENSE, INCOME, MoneyChart, SAVINGS } from '../components/charts.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import Progress from '../components/Progress.jsx';
import SafeToSpend from '../components/SafeToSpend.jsx';
import Segmented from '../components/Segmented.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import Upcoming from '../components/Upcoming.jsx';
import { addDays, formatDay, formatMonth, formatPaise, formatRupees, formatShortMonth } from '../format.js';
import { useLoad } from '../useLoad.js';

const CHARTS = {
  both: { lines: [INCOME, EXPENSE], text: 'Money received and money spent in each month.' },
  spending: { lines: [EXPENSE], text: 'How your spending moves from month to month.' },
  savings: { lines: [SAVINGS], text: 'Income minus expenses. A bar below zero means you spent more than you received.' },
};

const INSIGHT_ICONS = { good: PiggyBank, warning: TriangleAlert, neutral: Lightbulb };

function Stat({ icon: Icon, name, value, note, tone }) {
  return (
    <div className={tone ? `stat ${tone}` : 'stat'}>
      <dt>
        <Icon aria-hidden="true" /> {name}
      </dt>
      <dd>{value}</dd>
      <dd className="stat-note">{note}</dd>
    </div>
  );
}

function CardHead({ title, to, link, children }) {
  return (
    <div className="card-head">
      <h2>{title}</h2>
      {to && <Link to={to}>{link}</Link>}
      {children}
    </div>
  );
}

function TrendCard({ trend }) {
  const [view, setView] = useState('both');
  const [length, setLength] = useState(6);
  const { lines, text } = CHARTS[view];
  return (
    <section className="card span-8">
      <CardHead title="Trends">
        <Segmented label="Number of months" options={[[3, '3 months'], [6, '6 months']]} value={length} onChange={setLength} />
      </CardHead>
      <Segmented
        label="Chart"
        options={[['both', 'Income vs expenses'], ['spending', 'Spending'], ['savings', 'Savings']]}
        value={view}
        onChange={setView}
      />
      <p className="muted chart-note">{text}</p>
      <MoneyChart data={trend.slice(-length)} lines={lines} label={(point) => formatShortMonth(point.start)} summary={text} />
    </section>
  );
}

function WeekCard({ weeks, isCurrent }) {
  const days = weeks.current.map((current, index) => ({
    day: addDays(weeks.from, index),
    current,
    previous: weeks.previous[index],
  }));
  const [first, second] = isCurrent ? ['This week', 'Last week'] : ['Last week of the month', 'Week before'];
  const sum = (list) => formatRupees(list.reduce((total, value) => total + value, 0));
  return (
    <section className="card span-6">
      <CardHead title="Weekly spending" />
      <p className="muted chart-note">
        {first}: <strong>{sum(weeks.current)}</strong>. {second}: <strong>{sum(weeks.previous)}</strong>.
      </p>
      <MoneyChart
        data={days}
        lines={[
          { key: 'previous', name: second, color: 'var(--quiet-bar)' },
          { key: 'current', name: first, color: 'var(--expense)' },
        ]}
        label={(point) => new Date(point.day).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}
        summary="Spending per day in two weeks, Monday to Sunday"
      />
    </section>
  );
}

function BudgetCard({ data }) {
  const { budget, categoryBudgets, month } = data;
  const alerts = categoryBudgets.filter((item) => item.alert >= 80);
  return (
    <section className="card span-6">
      <CardHead title="Monthly budget" to="/budgets" link="Manage budgets" />
      {budget ? (
        <>
          <p className="budget-main">
            <strong>{budget.percent}%</strong> used
          </p>
          <Progress percent={budget.percent} tone={budgetTone(budget)} label="Monthly budget used" />
          <dl className="three">
            <div>
              <dt>Budget</dt>
              <dd>{formatRupees(budget.limitPaise)}</dd>
            </div>
            <div>
              <dt>Spent</dt>
              <dd>{formatRupees(budget.spentPaise)}</dd>
            </div>
            <div>
              <dt>{budget.remainingPaise < 0 ? 'Over by' : 'Remaining'}</dt>
              <dd>{formatRupees(Math.abs(budget.remainingPaise))}</dd>
            </div>
          </dl>
          <BudgetStatus budget={budget} />
        </>
      ) : (
        <div className="mini-empty">
          <p className="muted">
            Set one limit for all spending in {formatMonth(month)} to see how much is left.
          </p>
          <Link className="button secondary" to="/budgets">
            <Target aria-hidden="true" /> Set a monthly budget
          </Link>
        </div>
      )}
      {alerts.length > 0 && (
        <ul className="alert-list">
          {alerts.map((item) => (
            <li key={item.id}>
              <CategoryIcon category={item.category} />
              <strong>{item.category}</strong>
              <span className={`pill ${budgetTone(item)}`}>{item.percent}% used</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { month, openTransaction } = useApp();
  const { data, error, loading, refreshing, reload } = useLoad(`/insights/dashboard?month=${month}`);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Your money at a glance</p>
        </div>
        <MonthPicker />
      </div>

      {loading && <Loading cards={5} />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data && !data.hasTransactions && (
        <EmptyState
          icon={ChartNoAxesColumn}
          title="Your dashboard starts with one transaction"
          text="Upload a bank statement or add a payment by hand. Every number here is calculated from your own data."
        >
          <Link className="button" to="/upload">
            <CloudUpload aria-hidden="true" /> Upload statement
          </Link>
          <button type="button" className="secondary" onClick={() => openTransaction()}>
            <Plus aria-hidden="true" /> Add transaction
          </button>
        </EmptyState>
      )}

      {data?.hasTransactions && (
        <div className={refreshing ? 'refreshing' : undefined}>
          <dl className="stats">
            <Stat
              tone="main"
              icon={Wallet}
              name="Total balance"
              value={formatRupees(data.balancePaise)}
              note="All income minus all expenses in this app"
            />
            <Stat icon={ArrowDownLeft} name="Income" value={formatRupees(data.incomePaise)} note={formatMonth(data.month)} />
            <Stat icon={ArrowUpRight} name="Expenses" value={formatRupees(data.expensePaise)} note={formatMonth(data.month)} />
            <Stat
              icon={data.savingsPaise < 0 ? TrendingDown : PiggyBank}
              name="Savings"
              value={formatRupees(data.savingsPaise)}
              note={data.savingsPaise < 0 ? 'More spent than received' : 'Income minus expenses'}
            />
            <Stat
              icon={Target}
              name="Budget left"
              value={data.budget ? formatRupees(data.budget.remainingPaise) : 'Not set'}
              note={data.budget ? `${data.budget.percent}% used` : 'Set it on the Budgets page'}
            />
          </dl>

          <div className="grid">
            <BudgetCard data={data} />
            {data.isCurrent ? (
              <SafeToSpend safe={data.safeToSpend} />
            ) : (
              <section className="card span-6">
                <CardHead title="Safe to spend per day" />
                <p className="muted">This estimate is only for the current month. Choose it at the top of the page.</p>
              </section>
            )}

            <TrendCard trend={data.trend} />
            <section className="card span-4">
              <CardHead title="Insights" />
              {data.insights.length > 0 ? (
                <ul className="insights">
                  {data.insights.map(({ tone, text }) => {
                    const Icon = INSIGHT_ICONS[tone];
                    return (
                      <li key={text} className={tone}>
                        <Icon aria-hidden="true" />
                        {text}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted">Insights appear when {formatMonth(data.month)} has transactions.</p>
              )}
            </section>

            <section className="card span-6">
              <CardHead title="Spending by category" to="/analytics" link="See analytics" />
              <CategoryBars items={data.categories.slice(0, 6)} />
            </section>
            <WeekCard weeks={data.weeks} isCurrent={data.isCurrent} />

            <section className="card span-6">
              <CardHead title="Recent transactions" to="/transactions" link="View all" />
              {data.recent.length > 0 ? (
                <ul className="rows">
                  {data.recent.map((item) => (
                    <li key={item.id}>
                      <CategoryIcon category={item.category ?? 'Other'} />
                      <div className="row-text">
                        <strong>{item.description}</strong>
                        <span className="muted">
                          {item.category ?? 'Other'}, {formatDay(item.date)}
                        </span>
                      </div>
                      <div className="row-end">
                        <b className={item.type === 'CREDIT' ? 'amount credit' : 'amount'}>
                          {item.type === 'CREDIT' ? '+' : '−'}
                          {formatPaise(item.amountPaise)}
                        </b>
                        <span className="muted">{item.type === 'CREDIT' ? 'Income' : 'Expense'}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No transactions in {formatMonth(data.month)}.</p>
              )}
            </section>

            <div className="span-6 stack">
              <section className="card">
                <CardHead title="Upcoming payments" to="/recurring" link="View all" />
                {data.upcoming.length > 0 ? (
                  <Upcoming items={data.upcoming.slice(0, 4)} today={data.today} />
                ) : (
                  <p className="muted">Nothing is due in the next 14 days.</p>
                )}
              </section>
              <section className="card">
                <CardHead title="Savings goals" to="/goals" link="View all" />
                {data.goals.length > 0 ? (
                  <ul className="goal-lines">
                    {data.goals.map((goal) => {
                      const percent = Math.floor((goal.savedPaise / goal.targetPaise) * 100);
                      return (
                        <li key={goal.id}>
                          <p>
                            <strong>{goal.name}</strong>
                            <span className="muted">
                              {formatRupees(goal.savedPaise)} of {formatRupees(goal.targetPaise)}
                            </span>
                          </p>
                          <Progress percent={percent} label={`${goal.name} saved`} />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="muted">No open goals. Start one for a laptop, a trip or an emergency fund.</p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
