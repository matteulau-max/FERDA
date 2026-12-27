export const permissions = {
  events: 'Read published updates and schedules',
  profile: 'Read my name, phone and handicap',
  edit: 'Replace my name, phone and handicap',
  survey: 'Read my Invitational questionnaire answers',
  submit: 'Replace my Invitational questionnaire answers',
}
export type Scope = keyof typeof permissions
