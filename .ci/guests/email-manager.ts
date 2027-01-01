const sendEmail = (prepare: () => BaseEmail) => {
  return new Promise((resolve, reject) => {
    try {
      const email = prepare();
      resolve(email.sendEmail());
    } catch (e) {
      reject(console.error(`${prepare.constructor.name}.sendEmail failed`, e));
    }
  });
};

const eventTypeDisableAttendeeEmail = (metadata?: EventTypeMetadata) => {
  return !!metadata?.disableStandardEmails?.all?.attendee;
};

const eventTypeDisableHostEmail = (metadata?: EventTypeMetadata) => {
  return !!metadata?.disableStandardEmails?.all?.host;
};

export const sendAddGuestsEmails = async (calEvent: CalendarEvent, newGuests: string[], metadata?: EventTypeMetadata) => {
  const calendarEvent = formatCalEvent(calEvent);

  const emailsToSend: Promise<unknown>[] = [];
  if (!eventTypeDisableHostEmail(metadata)) {
    emailsToSend.push(sendEmail(() => new OrganizerAddGuestsEmail({ calEvent: calendarEvent })));

    if (calendarEvent.team?.members) {
      for (const teamMember of calendarEvent.team.members) {
        emailsToSend.push(
          sendEmail(() => new OrganizerAddGuestsEmail({ calEvent: calendarEvent, teamMember }))
        );
      }
    }
  }
  if (!eventTypeDisableAttendeeEmail(metadata)) {
    emailsToSend.push(
      ...calendarEvent.attendees.map((attendee) => {
        if (newGuests.includes(attendee.email)) {
          return sendEmail(() => new AttendeeScheduledEmail(calendarEvent, attendee));
        } else {
          return sendEmail(() => new AttendeeAddGuestsEmail(calendarEvent, attendee));
        }
      })
    );
  }
  await Promise.all(emailsToSend);
};
