import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CircleAlert,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  Users,
} from 'lucide-react'
import { Panel } from '../components/ui'
import {
  awaitingApprovalCount,
  nextScheduledPost,
  recentSocialPosts,
  socialActionsNeeded,
  socialInsightsRepository,
  summariseSocialPerformance,
  topSocialPosts,
} from '../lib/socialInsights'
import type { SocialPostPerformance } from '../lib/socialInsights'
import { socialScheduleRepository } from '../lib/socialScheduleRepository'
import './social-overview.css'

const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

const todayLondon = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(
    new Date(),
  )

function PostRow({ post }: { post: SocialPostPerformance }) {
  return (
    <li className="social-overview-post">
      <a href={post.permalink} target="_blank" rel="noreferrer">
        <span className="social-overview-post-title">
          {post.title}
          <small>{formatDate(post.date)}</small>
        </span>
        <span className="social-overview-post-metrics">
          <span>
            <Eye size={13} /> {post.views.toLocaleString('en-GB')}
          </span>
          <span>
            <Heart size={13} /> {post.reactions}
          </span>
          <span>
            <MessageCircle size={13} /> {post.comments}
          </span>
          <span>
            <Share2 size={13} /> {post.shares}
          </span>
        </span>
      </a>
    </li>
  )
}

/**
 * Dashboard snapshot of organic social performance. Data comes through
 * the insights repository (currently the 18 Dec 2026 snapshot); the
 * schedule figures read the same repository the Social Media tab uses.
 */
export default function SocialOverview() {
  const insights = useMemo(() => socialInsightsRepository.load(), [])
  const schedule = useMemo(() => socialScheduleRepository.load(), [])
  const summary = summariseSocialPerformance(insights.posts)
  const recent = recentSocialPosts(insights.posts, 5)
  const top = topSocialPosts(insights.posts, 3)
  const actions = socialActionsNeeded(insights, schedule)
  const next = nextScheduledPost(schedule, todayLondon())
  const awaiting = awaitingApprovalCount(schedule)

  return (
    <Panel
      title="Social Media"
      action={{ label: 'Open scheduler', to: '/social' }}
      className="social-overview"
    >
      <div className="social-overview-stats">
        <div>
          <strong>{insights.facebookFollowers.toLocaleString('en-GB')}</strong>
          <span>
            <Users size={13} /> Facebook followers
          </span>
        </div>
        <div>
          <strong>{insights.instagramFollowers}</strong>
          <span>
            <Users size={13} /> Instagram followers
          </span>
        </div>
        <div>
          <strong>{summary.medianViews}</strong>
          <span>
            <Eye size={13} /> Median views per post
          </span>
        </div>
        <div>
          <strong>{summary.totalViews.toLocaleString('en-GB')}</strong>
          <span>
            <Eye size={13} /> Post views, {summary.postCount} posts
          </span>
        </div>
        <div className={awaiting > 0 ? 'social-stat-attention' : undefined}>
          <strong>{awaiting}</strong>
          <span>
            <CircleAlert size={13} /> Awaiting approval
          </span>
        </div>
      </div>

      <div className="social-overview-grid">
        <div>
          <h3>Recent posts</h3>
          <ul className="social-overview-posts">
            {recent.map((post) => (
              <PostRow key={post.permalink} post={post} />
            ))}
          </ul>
          <h3>Top posts</h3>
          <ul className="social-overview-posts">
            {top.map((post) => (
              <PostRow key={post.permalink} post={post} />
            ))}
          </ul>
        </div>

        <div>
          <h3>Actions needed</h3>
          {actions.length ? (
            <ul className="social-overview-actions">
              {actions.map((action) =>
                action.external ? (
                  <li
                    key={`${action.kind}-${action.href}`}
                    className={'social-action-' + action.kind}
                  >
                    <a href={action.href} target="_blank" rel="noreferrer">
                      <span>
                        <strong>{action.label}</strong>
                        <small>{action.detail}</small>
                      </span>
                      <ArrowUpRight size={15} />
                    </a>
                  </li>
                ) : (
                  <li
                    key={`${action.kind}-${action.href}`}
                    className={'social-action-' + action.kind}
                  >
                    <Link to={action.href}>
                      <span>
                        <strong>{action.label}</strong>
                        <small>{action.detail}</small>
                      </span>
                      <ArrowRight size={15} />
                    </Link>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="social-overview-clear">
              Nothing needs attention right now.
            </p>
          )}

          <h3>Next scheduled post</h3>
          {next ? (
            <p className="social-overview-next">
              <CalendarClock size={15} />
              <span>
                <strong>{next.title}</strong>
                <small>
                  {formatDate(next.date)} at {next.time} ·{' '}
                  {next.platforms === 'both'
                    ? 'Facebook + Instagram'
                    : 'Facebook'}
                </small>
              </span>
            </p>
          ) : (
            <p className="social-overview-clear">
              Nothing scheduled — approve posts in the Social Media tab.
            </p>
          )}

          <h3>Account, last 90 days</h3>
          <dl className="social-overview-account">
            <div>
              <dt>Views</dt>
              <dd>{insights.accountViews}</dd>
            </div>
            <div>
              <dt>Unique viewers</dt>
              <dd>{insights.accountUniqueViewers}</dd>
            </div>
            <div>
              <dt>Engagement incl. clicks</dt>
              <dd>{insights.accountEngagement}</dd>
            </div>
            <div>
              <dt>Profile visits</dt>
              <dd>{insights.accountProfileVisits}</dd>
            </div>
            <div>
              <dt>New followers</dt>
              <dd>{insights.newFollowers}</dd>
            </div>
          </dl>
          <p className="social-overview-note">
            Account figures include ads and other content, so they run far
            higher than organic post views above.
          </p>
        </div>
      </div>

      <div className="panel-foot">
        <span className="hollow-dot" /> Snapshot from{' '}
        {formatDate(insights.snapshotDate)} 2026 ({insights.periodLabel}). Live
        figures arrive with the shared database step.{' '}
        <Link to="/social">
          Social Media tab <ArrowRight size={13} />
        </Link>
      </div>
    </Panel>
  )
}
