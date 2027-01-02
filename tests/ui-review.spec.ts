import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { MOCK_TOURNAMENT } from '../src/lib/mockData'

const origin = 'http://127.0.0.1:4173'
test.beforeEach(async ({ context }) => {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/api/')) {
      if (route.request().method() !== 'GET') return route.abort()
      const action = url.searchParams.get('action')
      if (action === 'getTournament') return route.fulfill({ json: MOCK_TOURNAMENT })
      if (action === 'listTournaments') return route.fulfill({ json: { tournaments: [{ slug: 'ui-review', name: 'FERDA UI Review', team1Name: MOCK_TOURNAMENT.teams.team1.name, team2Name: MOCK_TOURNAMENT.teams.team2.name, playerCount: MOCK_TOURNAMENT.players.length, sessionCount: MOCK_TOURNAMENT.sessions.length, matchCount: MOCK_TOURNAMENT.sessions.reduce((n,s)=>n+s.matches.length,0), createdAt: '2026-01-01T00:00:00Z' }] } })
      return route.abort()
    }
    return route.continue()
  })
})
for (const screen of [
  { name: 'hub', path: '/', ready: 'FERDA UI Review' },
  { name: 'leaderboard', path: '/t/ui-review', ready: 'Team USA' },
  { name: 'scorecard', path: '/t/ui-review/match/M001', ready: 'Morning Scramble' },
  { name: 'hole', path: '/t/ui-review/match/M001?hole=1', ready: 'Hole 1' },
]) {
  test(screen.name, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(screen.path)
    await expect(page.getByText(screen.ready, { exact: false }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await info.attach(screen.name, { body: await page.screenshot({ fullPage: true, animations: 'disabled' }), contentType: 'image/png' })
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
    await info.attach(screen.name+'-accessibility', { body: JSON.stringify(accessibility.violations, null, 2), contentType: 'application/json' })
    expect(errors).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy()
  })
}
test('round selection', async ({ page }) => {
  await page.goto('/t/ui-review')
  const rounds = page.getByRole('navigation', { name: 'Cumulative Cup score by round' }).getByRole('button')
  await expect(rounds.first()).toBeVisible()
  await rounds.last().click()
  await expect(rounds.last()).toHaveAttribute('aria-pressed', 'true')
})
test('hole navigation', async ({ page }) => {
  await page.goto('/t/ui-review/match/M001?hole=1')
  await expect(page.getByRole('button', { name: 'Next hole' })).toBeVisible()
  await page.getByRole('button', { name: 'Next hole' }).click()
  await expect(page.getByRole('navigation', { name: 'Hole selection' })).toContainText('Hole 2')
})

test('offline score edit is queued locally', async ({ page, context }) => {
  await page.goto('/t/ui-review/match/M001?hole=1')
  await page.getByRole('button', { name: 'Edit scores' }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Increase Matt score' }).click()
  await expect(page.getByText('Saved on this device · waiting to sync')).toBeVisible()
  expect(await page.evaluate(() => Object.keys(localStorage).some(k=>k.startsWith('ferda-score-v1:')))).toBeTruthy()
})

test('best ball scorecard shows individual players and par', async ({ page }, info) => {
  await page.goto('/t/ui-review/match/M003')
  const card = page.getByRole('dialog', { name: 'Full match scorecard' })
  await expect(card).toBeVisible()
  const table = card.locator('.match-card-grid')
  await expect(table).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'Par', exact: true })).toBeVisible()
  for (const name of ['Matt','Chris','Nick','Danny']) await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible()
  const firstHole = table.locator('tbody tr').first()
  await expect(firstHole.locator('.card-par')).toHaveText('4')
  await expect(firstHole.locator('.gross-mark')).toHaveCount(4)
  for (const [i, score] of ['5','4','4','5'].entries()) await expect(firstHole.locator('.gross-mark').nth(i)).toHaveText(new RegExp('^'+score))
  await expect(table.getByRole('columnheader', { name: 'Lead', exact: true })).toBeVisible()
  await expect(table.locator('tbody tr .card-lead').first()).not.toHaveText('–')
  expect(await table.locator('[data-won=true]').count()).toBeGreaterThan(0)
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  await info.attach('best-ball-accessibility', { body: JSON.stringify(accessibility.violations, null, 2), contentType: 'application/json' })
  await info.attach('best-ball-scorecard', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
})

test('Quick Match resumes and finishes a solo nine', async ({page},info) => {
  await page.goto('/play')
  const capture = async (name:string) => info.attach(name, {
    body: await page.screenshot({ fullPage:true }), contentType:'image/png'
  })
  await page.getByPlaceholder('Select or type a course').fill('Dyker Beach')
  await page.getByText('Back 9',{exact:true}).click()
  await page.getByPlaceholder('Your name').fill('Matt')
  await capture('quick setup')
  await page.getByText('Start round').click()
  for(let n=10;n<=18;n++) {
    if(n===11) await page.reload()
    await expect(page.getByText('Hole '+n,{exact:true})).toBeVisible()
    await page.getByText('Enter scores',{exact:true}).click()
    await page.getByText('Enter 4',{exact:true}).click()
    if(n===11) await capture('quick scoring')
    await page.getByRole('button',{name:n===18?'Finish round':'Next unscored hole →',exact:true}).click()
  }
  await expect(page.getByRole('cell',{name:'36'})).toBeVisible()
  await capture('quick results')
})

test('Quick Match calculates singles, best ball and round-only allowances', async () => {
  const { freshRound, standings } = await import('../src/lib/quick')
  const r = freshRound()
  r.golfers = ['Matt','Jake'].map(name=>({name,index:'0'}))
  r.set = 'Front 9'
  r.match = true
  for(let h=1;h<=5;h++) r.scores[h]=[4,5]
  expect(standings(r).status).toBe('Matt 5 & 4 · Thru 5')
  r.handicap=true
  r.golfers[1].index='18'
  expect(standings(r).status).toBe('All square · Thru 5')
  expect(standings(r).players[1].gross).toBe(25)
  r.format='Best ball'; r.golfers[1].team='A'; r.golfers.push({team:'B',name:'Sam',index:'0'},{name:'Alex',index:'0'})
  r.scores={1:[4,5,3,6]}
  expect(standings(r).status).toBe('Team B 1 up · Thru 1')
})

test('team stroke totals use each hole, and scramble accepts one score per side', async () => {
  const {freshRound,standings,formatIssue}=await import('../src/lib/quick')
  const r=freshRound()
  r.format='Best ball'
  r.golfers=['Matt','Jake','Sam','Chris'].map(name=>({name,index:'0'}))
  r.scores={1:[3,4,6,5],2:[7,5,4,4]}
  expect(standings(r).ranked.map(g=>[g.roster,g.gross])).toEqual([['Matt & Sam',7],['Jake & Chris',8]])
  r.format='Scramble'
  r.golfers.pop()
  r.scores={1:[4,5],2:[3,6]}
  expect(formatIssue(r)).toBe('')
  expect(standings(r).players.map(g=>[g.roster,g.gross])).toEqual([['Matt & Sam',7],['Jake',11]])
  r.golfers[1].team='A'
  expect(formatIssue(r)).toBeTruthy()
})

test('pick scramble partners and keep assignments on reload', async ({page},info)=>{
  await page.goto('/play')
  await page.getByPlaceholder('Select or type a course').fill('Dyker Beach')
  await page.getByText('Two teams',{exact:true}).click()
  await page.getByText('Scramble',{exact:true}).click()
  await page.getByLabel('Scoring',{exact:true}).selectOption('match')
  await page.getByPlaceholder('Your name').fill('Matt')
  for(const name of ['Jake','Sam','Chris']){
    await page.getByText('+ Add guest').click()
    await page.getByPlaceholder('Guest name').last().fill(name)
  }
  await page.getByLabel('Team B for player 3').click()
  await expect(page.getByText('Start round')).toBeDisabled()
  await page.getByLabel('Team A for player 4').click()
  await info.attach('team setup',{body:await page.screenshot({fullPage:true}),contentType:'image/png'})
  await page.getByText('Start round').click()
  await page.reload()
  await page.getByText('Enter scores',{exact:true}).click()
  await expect(page.getByText('Matt & Chris')).toBeVisible()
  await expect(page.getByText('Jake & Sam')).toBeVisible()
  await expect(page.getByText('Enter 4',{exact:true})).toHaveCount(2)
  await page.getByText('Enter 4',{exact:true}).first().click()
  await page.getByText('Enter 4',{exact:true}).click()
  await page.getByLabel('Increase Team B').click()
  await expect(page.getByText('Team A 1 up · Thru 1')).toBeVisible()
  await info.attach('team scoring',{body:await page.screenshot(),contentType:'image/png'})
})

test('Ferda header connects the tournament hub and Clubhouse', async ({ page }, info) => {
  await page.goto('/tournaments')
  await expect(page.getByRole('heading', { name: 'Tournaments', exact: true })).toBeVisible()
  await expect(page.getByText('FERDA UI Review').first()).toBeVisible()
  await info.attach('events', { body: await page.screenshot(), contentType: 'image/png' })
  await page.getByRole('link', { name: 'Back to Clubhouse' }).click()
  await expect(page.getByRole('heading', { name: 'Clubhouse', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open sign-in menu' }).click()
  await expect(page.getByRole('group', { name: 'Ferda account' })).toBeVisible()
})

for (const owner of [false, true]) {
  test('Clubhouse timeline for ' + (owner ? 'owner' : 'player'), async ({ page }, info) => {
    const slug = 'ferda-invitational-2027'
    await page.addInitScript(() => sessionStorage.setItem('ferda-organizer-session', JSON.stringify({
      access_token: 'mock', expires_at: Math.floor(Date.now()/1000)+3600,
    })))
    await page.route('**/api/exec?action=listTournaments', route => route.fulfill({json:{
      tournaments:[{slug,name:'2027 Ferda Invitational',matchCount:0}],
    }}))
    await page.route('**/api/planning?*', route => route.fulfill({status:owner ? 204 : 403}))
    let submitted = false
    await page.route('**/api/questionnaire?view=mine', route => route.fulfill({json:{
      response:submitted ? {playerName:'Sam'} : null,
    }}))
    await page.goto('/clubhouse')
    await expect(page.getByText('Complete questionnaire', {exact:false})).toBeVisible()
    await expect(page.getByRole('article')).toHaveCount(1)
    const settings = page.getByRole('button',{name:'Owner settings'})
    if (owner) {
      await settings.click()
      await expect(page.getByText('Manage players')).toHaveAttribute('href','/t/'+slug+'/setup?section=players')
      await expect(page.getByText('Questionnaire results')).toHaveAttribute('href','/road-to-ferda/results')
    } else {
      await expect(settings).toHaveCount(0)
    }
    await info.attach(owner?'owner':'player',{body:await page.screenshot(),contentType:'image/png'})
    if (owner) {
      await page.keyboard.press('Escape')
      await expect(settings).toHaveAttribute('aria-expanded','false')
    }
    submitted=true
    await page.reload()
    await expect(page.getByText('Submitted')).toBeVisible()
    await expect(page.getByText('Up next')).toBeVisible()
    await expect(page.getByText('Review or edit answers',{exact:false})).toBeVisible()
  })
}

test('members can browse, search and link a golfer with their index', async ({page},info)=>{
  await page.addInitScript(()=>sessionStorage.setItem('ferda-organizer-session',JSON.stringify({
    access_token:'member-example',expires_at:Math.floor(Date.now()/1000)+3600,
  })))
  await page.route('**/api/profile?view=members*',route=>{
    const req=route.request()
    const q=new URL(req.url()).searchParams.get('q') || ''
    if(req.headers()['authorization']!=='Bearer member-example')return route.fulfill({status:401})
    return route.fulfill({json:{members:[
      {id:'1',name:'Sam Green',index:'12.4'},
      {id:'2',name:'Alex Lee',index:null},
      {id:'3',name:'Ferda member 801EDA',index:null}
    ].filter(m=>m.name.toLowerCase().includes(q.toLowerCase())),more:false}})
  })
  await page.goto('/play')
  await page.getByPlaceholder('Your name').fill('Matt')
  await page.getByText('Find buddies').click()
  await expect(page.getByText('Ferda member 801EDA')).toBeVisible()
  await info.attach('members',{body:await page.screenshot({fullPage:true}),contentType:'image/png'})
  await page.getByLabel('Search Ferda members').fill('sam')
  await expect(page.getByText('Sam Green')).toBeVisible()
  await expect(page.getByText('Alex Lee')).toHaveCount(0)
  await page.getByText('Sam Green').click()
  await expect(page.getByLabel('Index for player 2')).toHaveValue('12.4')
  await page.getByText('Find buddies').click()
  await expect(page.getByRole('button',{name:/Sam Green/})).toBeDisabled()
})

test('avatar accepts large camera photos and enforces the 20 MB cap', async ({page})=>{
  await page.goto('/profile')
  const result=await page.evaluate(async path=>{
    const {prepareAvatar}=await import(path)
    const canvas=document.createElement('canvas')
    canvas.width=3000
    canvas.height=2000
    const jpg=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg'))
    const photo=await prepareAvatar(new File([jpg!,new Uint8Array(5*1024*1024)],'large.jpg',{type:'image/jpeg'}))
    const img=new Image()
    img.src=URL.createObjectURL(photo)
    await img.decode()
    let error=''
    try{await prepareAvatar(new File([new Uint8Array(20*1024*1024+1)],'large.jpg',{type:'image/jpeg'}))}
    catch(e){error=String(e)}
    return {size:photo.size,width:img.width,height:img.height,error}
  },'/src/lib/avatar.ts')
  expect(result.size).toBeLessThan(2*1024*1024)
  expect(result.width).toBe(1024)
  expect(result.height).toBe(683)
  expect(result.error).toContain('20 MB')
})

test('password login survives closing the tab and sign-out reaches other tabs', async ({ page, context }) => {
  await page.route('**/mock-auth/auth/v1/token?grant_type=password', route => route.fulfill({
    json: { access_token: 'example', refresh_token: 'first', expires_in: 3600 },
  }))
  await page.goto('/')
  await page.getByLabel('Open sign-in menu').click()
  const menu = page.getByRole('group', { name: 'Ferda account' })
  await menu.getByLabel('Email').fill('test@example.org')
  await menu.getByLabel('Password').fill('example-only')
  await menu.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByLabel('Open player profile menu')).toBeVisible()
  await page.close()
  const home = await context.newPage()
  await home.goto('/')
  await home.getByLabel('Open player profile menu').click()
  const organizer = await context.newPage()
  await organizer.goto('/t/ui-review/organizer')
  await organizer.getByRole('button', {name:'Sign out'}).click()
  await expect(home.getByLabel('Open sign-in menu')).toBeVisible()
  await home.reload()
  await expect(home.getByLabel('Open sign-in menu')).toBeVisible()
})

test('expired session renews once across tabs and revoked sessions are cleared', async ({ page, context }) => {
  let requests = 0
  await context.route('**/mock-auth/auth/v1/token?grant_type=refresh_token', route => {
    requests++
    return route.request().postDataJSON().refresh_token === 'first'
      ? route.fulfill({ json: { access_token:'renewed', refresh_token:'second', expires_in:3600 } })
      : route.fulfill({ status:400, json:{error:'invalid_grant'} })
  })
  await page.goto('/#access_token=example&refresh_token=first&token_type=bearer&expires_in=3600')
  await expect(page.getByLabel('Open player profile menu')).toBeVisible()
  await expect(page).toHaveURL(origin + '/')
  const expire = () => page.evaluate(() => {
    const key = 'ferda-organizer-session'
    const session = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({...session, expires_at:1}))
  })
  await expire()
  const other = await context.newPage()
  await Promise.all([page.reload(),other.goto('/')])
  for (const tab of [page,other]) await expect(tab.getByLabel('Open player profile menu')).toBeVisible()
  expect(requests).toBe(1)
  await other.close()
  await expire()
  await page.reload()
  await expect(page.getByLabel('Open sign-in menu')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ferda-organizer-session'))).toBeNull()
})

test('session refresh keeps unsaved profile edits', async ({ page }) => {
  await page.route('**/api/profile', route => route.fulfill({json:{
    userId:'example', email:'test@example.org', profile:{full_name:'Test Player'}
  }}))
  await page.route('**/mock-auth/auth/v1/token?grant_type=refresh_token', route =>
    route.fulfill({json:{access_token:'renewed',refresh_token:'next',expires_in:3600}}))
  await page.goto('/profile#access_token=example&refresh_token=first&token_type=bearer&expires_in=3600')
  const field = page.getByLabel('Full name')
  await expect(field).toHaveValue('Test Player')
  await field.fill('Unsaved edit')
  await page.evaluate(() => {
    const key = 'ferda-organizer-session'
    const old = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key,JSON.stringify({...old,expires_at:Date.now()/1000+45}))
    window.dispatchEvent(new Event('online'))
  })
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ferda-organizer-session')!).access_token)).toBe('renewed')
  await expect(field).toHaveValue('Unsaved edit')
})

test('career records from settled archive matches', async ({page}, info) => {
  const data = structuredClone(MOCK_TOURNAMENT)
  data.sessions = [data.sessions[0]]
  data.sessions[0].holeSet = 'Front 9'
  data.sessions[0].useHandicap = false
  data.sessions[0].matches = [data.sessions[0].matches[0]]
  await page.route('**/api/exec?**getTournament**', route => route.fulfill({json:data}))
  await page.route('**/api/exec?action=listTournaments', route => route.fulfill({json:{tournaments:[
    {slug:'ferda-invitational-2026',name:'July Invitational',matchCount:1}
  ]}}))
  await page.goto('/history')
  const picker = page.getByLabel('Choose golfer')
  await picker.selectOption({label:'Matt'})
  await expect(page.getByText('1 – 0 – 0',{exact:true}).first()).toBeVisible()
  await expect(page.getByText('Head to head')).toBeVisible()
  await expect(page.getByText('Jake',{exact:true}).last()).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.screenshot({path:info.outputPath('career.png'),fullPage:true})
})

test('questionnaire draft survives reload', async ({page}) => {
  await page.route('**/api/questionnaire?view=mine',route=>route.fulfill({json:{response:null}}))
  await page.goto('/road-to-ferda#access_token=a.eyJzdWIiOiIxIn0.z&refresh_token=first&token_type=bearer&expires_in=3600')
  const choice = page.getByRole('radio',{name:'No',exact:true})
  await choice.check()
  await expect(page.getByText(/Draft saved/)).toBeVisible()
  await page.reload()
  await expect(choice).toBeChecked()
})

test('invite callback and RSVP changes survive reopening', async ({page}) => {
  let status = ''
  await page.route('**/api/register?t=invite', route => {
    if (route.request().method()==='POST') status = route.request().postDataJSON().status
    return route.fulfill({json:{tournament:{name:'Test Invitational'},email:'test@example.org',userId:'example',
      profile:{full_name:'Test Player',phone:'5551234567',handicap_index:10},
      registration:status ? {rsvp_status:status,handicap_index:10} : null}})
  })
  const url = '/t/invite/register'
  await page.goto(url)
  await expect(page.getByText('Join this tournament')).toBeVisible()
  await page.goto(url+'#access_token=example&refresh_token=first&token_type=bearer&expires_in=3600')
  await page.reload()
  for (const label of ['Going','Maybe','Not going']) {
    const choice = page.getByRole('radio',{name:label,exact:true})
    await choice.check()
    await page.getByRole('button',{name:/Submit RSVP|Update RSVP/}).click()
    await expect(page.getByText(/Your RSVP is saved/)).toBeVisible()
    await page.reload()
    await expect(page.getByText('Test Invitational')).toBeVisible()
    await expect(choice).toBeChecked()
  }
})
