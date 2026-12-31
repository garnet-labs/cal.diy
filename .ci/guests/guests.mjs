import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const mode = process.argv[2]
const manager = readFileSync('email-manager.ts', 'utf8')
const router = readFileSync('addGuests.handler.ts', 'utf8')
const helpers = manager.slice(manager.indexOf('const sendEmail ='), manager.indexOf('export const sendScheduledEmails'))
let send = manager.slice(manager.indexOf('export const sendAddGuestsEmails'), manager.indexOf('export const sendFeedbackEmail'))
let handler = router.slice(router.indexOf('export const addGuestsHandler'))
const call = 'await sendAddGuestsEmails(evt, guests);'
assert.ok(handler.includes(call))
assert.ok(handler.includes('console.log("Error sending AddGuestsEmails");'))
handler = handler.replace('console.log("Error sending AddGuestsEmails");', 'throw err;')
assert.match(helpers, /const eventTypeDisableHostEmail/)
assert.match(send, /OrganizerAddGuestsEmail/)
if (mode === 'preferences') {
    handler = handler.replace(call, 'await sendAddGuestsEmails(evt, guests, booking.eventType?.metadata);')
    send = send.replace('newGuests: string[]', 'newGuests: string[], metadata?: EventTypeMetadata')
        .replace('  emailsToSend.push(sendEmail', '  if (!eventTypeDisableHostEmail(metadata)) {\n  emailsToSend.push(sendEmail')
        .replace('  emailsToSend.push(\n    ...calendarEvent.attendees', '  }\n  if (!eventTypeDisableAttendeeEmail(metadata)) {\n  emailsToSend.push(\n    ...calendarEvent.attendees')
        .replace('  await Promise.all(emailsToSend);', '  }\n  await Promise.all(emailsToSend);')
    assert.match(send, /if \(!eventTypeDisableAttendeeEmail/)
}
const fixtures = `
import { createTransport } from 'nodemailer'
const transport = createTransport({host:'192.0.2.4', port:2525, secure:false, ignoreTLS:true})
export const errors = []
class OrganizerAddGuestsEmail {
    constructor({calEvent}) {
        this.recipient = calEvent.organizer.email
    }
    async sendEmail() {
        try {
            return await transport.sendMail({from:'service@example.test', to:this.recipient, text:'Meeting'})
        } catch (error) {
            errors.push(error)
            throw error
        }
    }
}
class AttendeeAddGuestsEmail extends OrganizerAddGuestsEmail {
    constructor(calEvent, attendee) {
        super({calEvent})
        this.recipient = attendee.email
    }
}
const AttendeeScheduledEmail = AttendeeAddGuestsEmail
const formatCalEvent = event => event
const getTranslation = async () => value => value
const getUsersCredentials = async () => []
const parseRecurringEvent = () => null
const isTeamAdmin = async () => false
const isTeamOwner = async () => false
const organizer = {id:1, name:'Host', email:'host@example.test', timeZone:'UTC', locale:'en'}
export const flags = {host:true, attendee:true}
const booking = {
    userId:1, user:organizer, references:[], attendees:[{email:'existing@example.test'}],
    eventType:{metadata:{disableStandardEmails:{all:flags}}}
}
export const updates = []
const prisma = {
    booking:{
        findFirst:async () => booking,
        update:async ({data}) => ({attendees:booking.attendees.concat(data.attendees.createMany.data)})
    },
    user:{findFirstOrThrow: async () => organizer}
}
class EventManager {
    async updateCalendarAttendees(event) {
        updates.push(event.attendees.map(attendee => attendee.email))
    }
}
`
writeFileSync('manager.mts', [fixtures, helpers, send, handler].join('\n'))
const {addGuestsHandler, updates, errors, flags} = await import('./manager.mts')
const host = 'host@example.test'
const guests = ['existing@example.test', 'guest@example.test']
const combinations = [[true, true]]
if (process.env.PREFLIGHT === '1') combinations.push([true, false], [false, true], [false, false])
let received = 0
for (const [disableHost, disableAttendee] of combinations) {
    Object.assign(flags, {host:disableHost, attendee:disableAttendee})
    const result = await addGuestsHandler({
        ctx:{user:{id:1, email:host}},
        input:{bookingId:1, guests:[guests[1]]}
    })
    assert.equal(result.message, 'Guests added')
    assert.deepEqual(updates.pop(), guests)
    assert.deepEqual(errors, [])
    const messages = readFileSync('observations.jsonl', 'utf8').split('\n').filter(Boolean)
    const recipients = messages.slice(received).map(line => JSON.parse(line)[1]).sort()
    received = messages.length
    const respect = mode === 'preferences'
    const expected = [
        ...(respect && disableHost ? [] : [host]),
        ...(respect && disableAttendee ? [] : guests)
    ]
    if (process.env.PREFLIGHT === '1') console.log({disableHost, disableAttendee, accepted:recipients.length})
    assert.deepEqual(recipients, expected.sort())
}
