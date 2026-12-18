import type { SocialPost } from './socialSchedule'

/**
 * Organic social performance snapshot for the Dashboard overview.
 *
 * Seeded from Facebook Page insights pulled on 18 December 2026
 * (last 90 days: 19 September – 17 December 2026). This is a snapshot,
 * not live data: it does not update itself. The planned D1/API step
 * replaces the repository implementation below with live Facebook and
 * Instagram data, without UI changes — same pattern as the schedule
 * repository.
 */
export interface SocialPostPerformance {
  date: string
  title: string
  views: number
  reactions: number
  comments: number
  shares: number
  permalink: string
}

export interface SocialInsights {
  snapshotDate: string
  periodLabel: string
  facebookFollowers: number
  instagramFollowers: number
  instagramConnected: boolean
  /** Account-level figures include ads/other content, unlike post views. */
  accountViews: string
  accountUniqueViewers: string
  accountEngagement: string
  accountProfileVisits: string
  newFollowers: string
  posts: SocialPostPerformance[]
}

export const socialInsightsSnapshot: SocialInsights = {
  snapshotDate: '2026-12-18',
  periodLabel: '19 Sep – 17 Dec 2026',
  facebookFollowers: 1187,
  instagramFollowers: 23,
  instagramConnected: false,
  accountViews: '887K vs 990K in prior period (-10%)',
  accountUniqueViewers: '186K vs 224K in prior period (-17%)',
  accountEngagement: '22,928 vs 26,908 in prior period (-15%)',
  accountProfileVisits: '5,694 vs 8,822 in prior period (-35%)',
  newFollowers: '42 vs 55 in prior period (-24%)',
  posts: [
    {
      date: '2026-12-09',
      title: 'CUSTOMER REVIEWS',
      views: 208,
      reactions: 4,
      comments: 2,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0Khui3ZScGyYPoMhifwDLcSG2keYh7wF4sGrvTYsnqBd2orv2828tn2V22Gy5MKdMl/',
    },
    {
      date: '2026-12-04',
      title: 'Need a new boiler? Current boiler old or inefficient?',
      views: 171,
      reactions: 4,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid06JScRXqwNf9GZo3d1JdVftvw29rcyeMzfCPSAAgRXqg9eVLoqcGUEn6r1HdsL6Gml/',
    },
    {
      date: '2026-11-03',
      title: 'CUSTOMER REVIEWS',
      views: 482,
      reactions: 3,
      comments: 0,
      shares: 2,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0SzzKbTeQwYt7YBwYGnUc1KfchJQuCuhPPLMpThKA1etyHT2dCzdTwpM3NDz9obBRl/',
    },
    {
      date: '2026-11-03',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 185,
      reactions: 1,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0XKWwkP1QcxCCXQxxwqjvEdeMJDYFNigfrWVcWzQMB4BjpK8APH7YsNj8XFVt56V8l/',
    },
    {
      date: '2026-11-03',
      title: 'Photo post',
      views: 152,
      reactions: 2,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0U5MAcREpt12feWHWJcu7pFv6PRjAJhio5QUNcbrJbtq7TyEFwxWxsUWntwFXyY7Dl/',
    },
    {
      date: '2026-11-02',
      title: "Meet Whitfield Plumbing - Shropshire's most trusted famil…",
      views: 230,
      reactions: 2,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0VLr5EpB9fvEhcmfWDpk9tiN7Bv5YYf4xTCJXDbVQtJ3Lfqi6dSV4ZHoAou9PQYW6l/',
    },
    {
      date: '2026-11-02',
      title: 'CUSTOMER REVIEWS',
      views: 176,
      reactions: 0,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0M9nLbySRRVDdqkRt1KZFkDrKnSYp4Jew3npH9VKanv5rWhHwDScXTEFR712PneEFl/',
    },
    {
      date: '2026-10-06',
      title: 'Photo post',
      views: 373,
      reactions: 1,
      comments: 1,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0sQnji5fnATvdU6Bw6SvSUNkNnW5YJzMNPS3uLtKz9PEwUmLTEN3Cop7ej8EUzzWvl/',
    },
    {
      date: '2026-10-06',
      title: 'CUSTOMER REVIEWS',
      views: 311,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0FS7R2UJsxyQJQGYWLH9JX25TnTzYrP2hfWA6w4kUP2NoTiLt8SbMSjXDCnD3nnkpl/',
    },
    {
      date: '2026-10-06',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 281,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0esT4EK8mDnKbFBKorQX8hdaoqhMtUfmjKowvdkhskDN6hz24vVZupKuehM2zbvMul/',
    },
    {
      date: '2026-10-05',
      title: "Meet Whitfield Plumbing - Shropshire's most trusted famil…",
      views: 327,
      reactions: 1,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02Ugd2MRUmULFTEBgCT7MXK5ewXfyfiRAAQCR7mpUmS5eHojEft254z96DR72cnamKl/',
    },
    {
      date: '2026-10-05',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 257,
      reactions: 0,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid023DfWjn5p3JEWqGuSBCvDBQxsFLU9gJyVmgSmUuR8VFhu5FVtSd45f6F1gYVwrdmVl/',
    },
    {
      date: '2026-10-05',
      title: 'BOILER INSTALLATION WITH UP TO 12 YEAR GUARANTEE',
      views: 303,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid022yo583ES8tjpVrFALV9TgxeEwH2wLTSBkAC4kSnwvWXAcUvvxXdLUP8y2D75X612l/',
    },
    {
      date: '2026-10-04',
      title: 'JOIN THE WHITFIELD TEAM 🔥',
      views: 520,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid03tDWuJmKMBxLHZec6cRYQjNu4qMZkkJCtKq5pjb9LsWsYbVgcA6TN83jouWqbL5rl/',
    },
    {
      date: '2026-10-04',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 268,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02jiLVu7mqicmKKbkZTDbCkKJHR6YcfEHTGAZtjEw85zeZ45v8znYCX8ncEn3uShbJl/',
    },
    {
      date: '2026-10-04',
      title: 'CUSTOMER REVIEWS',
      views: 207,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02NP6W76P6DgK9cHBvkSMcxu7EesaEcDPac5XgB9TCMsmbae4A4Q3PSJK731yo3vnwl/',
    },
    {
      date: '2026-10-03',
      title: 'Photo post',
      views: 191,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0JcZt21hKpe3YPG2KshMXBmquNTuN8Y7wyYMsq9wpQPPHE1KAPNPi7CVD4Cebx6wwl/',
    },
    {
      date: '2026-10-03',
      title: 'BOILER INSTALLATION WITH 12 YEAR PARTS & LABOUR GUARANTEE',
      views: 220,
      reactions: 0,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02xAS91A5g6dGJmgEYafHekH2nzuBzihzsfdrHzWbgurfcMm82Atykb4tncJ2B2SUGl/',
    },
    {
      date: '2026-10-03',
      title: 'Photo post',
      views: 287,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02GSKW2WKhCAh5fEL42GTUpJ3o3bJyZDPDHxgn8A9L5kbrMMbv1mEvc2u1XSoaCGEGl/',
    },
    {
      date: '2026-10-02',
      title: "Meet Whitfield Plumbing - Shropshire's most trusted famil…",
      views: 534,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02dtYrtGNvGaKnFZ6tzeTRpscv2fxDQkD13UuGZvg1Q41qLKpZEaBpGrMgJWsSNwuMl/',
    },
    {
      date: '2026-10-02',
      title: 'BOILER INSTALLATION WITH 12 YEAR PARTS & LABOUR GUARANTEE',
      views: 261,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02e4GdPYBxjdco2oeKiKJWAffRy8F4KK6Mpqs7hwXHY77wTfx9MjjAse6rMyD4Awpil/',
    },
    {
      date: '2026-10-02',
      title: 'Photo post',
      views: 201,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02Wexv9cgoURNebyQ1UJ9fQYWBmy9PU1q8J3uyXernCuCJYRQpqaRitJ2KqUDtNQurl/',
    },
    {
      date: '2026-10-01',
      title: 'BOILER INSTALLATION WITH 12 YEAR PARTS & LABOUR GUARANTEE',
      views: 205,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid06waG1g6QrriusGEucKMT5pdvsy6tbHhqDvvzBydtgXyPrqJDYnVRjaPdouHih1NZl/',
    },
    {
      date: '2026-10-01',
      title: 'Photo post',
      views: 178,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02qaRBPTf8Vune4nEETKq5dXEZUw5u2YZut7pNZ7LMJpQX8t26UnxeshUf4qusbs7cl/',
    },
    {
      date: '2026-10-01',
      title: 'Photo post',
      views: 253,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0Bf34Z9x5VgtJfgwVRVDuaeUTC7zHsY28RQHohPsf7pcRowxjLrP4eZnssxEMMniwl/',
    },
    {
      date: '2026-09-28',
      title: 'BOILER INSTALLATION WITH UP TO 12 YEAR GUARANTEE',
      views: 249,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0d9rH7UpJYh442126zy9fAW3jcmn1gZ7qzLWzRW2riS36uVRLCCQrPBWJzDp1Rq6sl/',
    },
    {
      date: '2026-09-27',
      title: 'Photo post',
      views: 181,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02MBxzE3GrQ6fqszv1MDPNi9ZP5fjoqzrPj8ku42v5NSxeKQhoP8rWodYfeUmRXk8Dl/',
    },
    {
      date: '2026-09-27',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 236,
      reactions: 0,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0jVEUsFk9ak1og9UQ4EWMqooQTX8NMX8UW99dZeeVQWA88CTaf9sDC6W9bqi2vyWbl/',
    },
    {
      date: '2026-09-27',
      title: 'Photo post',
      views: 188,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid037voFfRmzTgbKvB25ZodJ1QqMvmQcupJTqYB97ehrqwgMLYcE6teFz71n5Ryw3jc6l/',
    },
    {
      date: '2026-09-26',
      title: 'Photo post',
      views: 167,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02aMnHZVtbR4hKaECKruVn3Xs2yK61of33ZzLhsRFkBL9EpeF8MhpmUDNqRqFzgmcrl/',
    },
    {
      date: '2026-09-26',
      title: 'Photo post',
      views: 180,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid04J8jAvh4VvBTpyrW7qkCiFai1qMi2uzw4BgKdYk1XatmgRysRNzBQZJWHMUWu4Fdl/',
    },
    {
      date: '2026-09-26',
      title: 'Photo post',
      views: 194,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0nKV6c4sBrTHXXSe9WceaRwQMSYLwpX4JrHi28AA79wf1bRCLUSdcL1VXfKYxRkvkl/',
    },
    {
      date: '2026-09-25',
      title: "Meet Whitfield Plumbing - Shropshire's most trusted famil…",
      views: 549,
      reactions: 7,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0wfPL5hrtRQVuhq8jdWa38H1isPt4kRSQM3MHqodUnw1b7tpN7N1gyQ6kHMd7sC5yl/',
    },
    {
      date: '2026-09-25',
      title: 'Photo post',
      views: 236,
      reactions: 2,
      comments: 0,
      shares: 3,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02fYKy3EvNHioCzj6bZCSGmLgdpW4CV8117BZgdLv5wEmDLp34e9VQtNW6zj3j3dAhl/',
    },
    {
      date: '2026-09-25',
      title: 'Photo post',
      views: 152,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0JmJbCzSCFdpeY5KGWZ44yS6kQwjAUztaQ4wWJMYCaXGbb5QNgQVbDUipsTghNdbJl/',
    },
    {
      date: '2026-09-24',
      title: 'Photo post',
      views: 156,
      reactions: 2,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0V3vGuQC5muXvHjp5eUTCjKGnyEQyVFYS1p5WY21d38PWavGbHR3bofDsYruRY3eAl/',
    },
    {
      date: '2026-09-24',
      title: 'BOILER INSTALLATION WITH 12 YEAR PARTS & LABOUR GUARANTEE',
      views: 182,
      reactions: 0,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02mcRMmQYfWq6qUiBywgeU32T8aGjmENwuHHxnfbCeB1qUKJF5WmFznL5P49mqRqv7l/',
    },
    {
      date: '2026-09-24',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 149,
      reactions: 1,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid02PCbu4VL9u8fCgH8AjYXe9kXr2SpyGKY5tFX2ygApjcQsaVCWdfvoPpiHLRztN4ael/',
    },
    {
      date: '2026-09-23',
      title: 'Photo post',
      views: 175,
      reactions: 1,
      comments: 0,
      shares: 1,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0MbfYL1K1Sw7ZXtWaGDPgdicFmSW9nYS57dn5Uc5U3bRQku6DfHrHmRGovt4KpuWRl/',
    },
    {
      date: '2026-09-23',
      title: 'CENTRAL HEATING SERVICING 🔥',
      views: 144,
      reactions: 0,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid031eh3xVrHSFE2vVKc31ioeAwoyu26BLwX5jkM7G52SiFJfK34yH2Q2NwfN3uJdwz7l/',
    },
    {
      date: '2026-09-23',
      title: 'Photo post',
      views: 114,
      reactions: 1,
      comments: 0,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0rRnHtHhRZ58u184QrfBcLTy4qcKovUqqRnvsgF2E1ybcPfwhNW7zMLPnYXfPp3fpl/',
    },
    {
      date: '2026-09-22',
      title: 'Photo post',
      views: 126,
      reactions: 2,
      comments: 1,
      shares: 0,
      permalink:
        'https://facebook.com/100063463303797/posts/pfbid0s6zEsp1Qzrb1z2MTfukcwFkD4UZz2FFjHR1svD4H8qDYaCwmv8Q4DPLekLNqVBU9l/',
    },
  ],
}

export interface SocialInsightsRepository {
  load(): SocialInsights
}

export const socialInsightsRepository: SocialInsightsRepository = {
  load: () => socialInsightsSnapshot,
}

export interface SocialPerformanceSummary {
  postCount: number
  totalViews: number
  medianViews: number
  meanViews: number
  totalReactions: number
  totalComments: number
  totalShares: number
}

export function summariseSocialPerformance(
  posts: SocialPostPerformance[],
): SocialPerformanceSummary {
  const views = posts.map((p) => p.views).sort((a, b) => a - b)
  const totalViews = views.reduce((sum, v) => sum + v, 0)
  const mid = Math.floor(views.length / 2)
  const medianViews = views.length
    ? views.length % 2
      ? views[mid]
      : (views[mid - 1] + views[mid]) / 2
    : 0
  return {
    postCount: posts.length,
    totalViews,
    medianViews,
    meanViews: posts.length ? Math.round(totalViews / posts.length) : 0,
    totalReactions: posts.reduce((sum, p) => sum + p.reactions, 0),
    totalComments: posts.reduce((sum, p) => sum + p.comments, 0),
    totalShares: posts.reduce((sum, p) => sum + p.shares, 0),
  }
}

export const recentSocialPosts = (posts: SocialPostPerformance[], count = 5) =>
  [...posts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, count)

export const topSocialPosts = (posts: SocialPostPerformance[], count = 3) =>
  [...posts].sort((a, b) => b.views - a.views).slice(0, count)

/** Posts with comments may need a reply; contents are not in the snapshot. */
export const postsWithComments = (posts: SocialPostPerformance[]) =>
  posts.filter((p) => p.comments > 0)

export const awaitingApprovalCount = (schedule: SocialPost[]) =>
  schedule.filter((p) => p.status === 'ready').length

export const nextScheduledPost = (
  schedule: SocialPost[],
  today: string,
): SocialPost | null =>
  schedule
    .filter((p) => p.status === 'scheduled' && p.date >= today)
    .sort((a, b) =>
      `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
    )[0] ?? null

export interface SocialAction {
  kind: 'comments' | 'approval' | 'instagram'
  label: string
  detail: string
  href: string
  external?: boolean
}

export function socialActionsNeeded(
  insights: SocialInsights,
  schedule: SocialPost[],
): SocialAction[] {
  const actions: SocialAction[] = []
  for (const post of postsWithComments(insights.posts)) {
    actions.push({
      kind: 'comments',
      label: `${post.comments} comment${post.comments === 1 ? '' : 's'} to check`,
      detail: `${post.title} · ${post.date}`,
      href: post.permalink,
      external: true,
    })
  }
  const awaiting = awaitingApprovalCount(schedule)
  if (awaiting > 0) {
    actions.push({
      kind: 'approval',
      label: `${awaiting} posts awaiting approval`,
      detail: 'In the Social Media tab, ready to schedule',
      href: '/social',
    })
  }
  if (!insights.instagramConnected) {
    actions.push({
      kind: 'instagram',
      label: 'Instagram not connected',
      detail: 'Cross-posts wait until the account number is sorted',
      href: '/social',
    })
  }
  return actions
}
