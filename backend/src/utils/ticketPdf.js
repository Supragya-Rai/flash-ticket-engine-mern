const PDFDocument = require('pdfkit');

/**
 * Generates a real PDF booking confirmation ticket in memory.
 */
function generateTicketPdf(booking, event, user) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 110).fill('#0f172a');
    doc.fillColor('#f59e0b').fontSize(12).font('Helvetica-Bold').text('FLASH TICKET ENGINE', 48, 32);
    doc.fillColor('#ffffff').fontSize(24).text('Booking Confirmation', 48, 52);
    doc.fillColor('#94a3b8').fontSize(10).font('Helvetica').text(`Ticket Code: ${booking.bookingCode}`, 48, 84);

    // Status badge
    doc.rect(440, 44, 108, 28).fill(booking.status === 'CONFIRMED' ? '#10b981' : '#64748b');
    doc.fillColor('#ffffff').fontSize(11).font('Helvetica-Bold').text(booking.status, 440, 52, {
      width: 108,
      align: 'center',
    });

    // Event Section
    let y = 140;
    doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold').text(event.title, 48, y);
    y += 28;
    doc.fillColor('#475569').fontSize(11).font('Helvetica');
    doc.text(`Venue: ${event.venue}, ${event.city}`, 48, y);
    y += 18;
    doc.text(`Event Date: ${new Date(event.eventDate).toUTCString()}`, 48, y);
    y += 18;
    doc.text(`Category: ${event.category}`, 48, y);

    // Divider
    y += 32;
    doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').lineWidth(1).stroke();
    y += 24;

    // Booking Details Table
    const rows = [
      ['Attendee', `${user.name} (${user.email})`],
      ['Booking ID', booking._id.toString()],
      ['Booking Code', booking.bookingCode],
      ['Quantity', `${booking.quantity} ticket(s)`],
      ['Price per Ticket', `INR ${booking.unitPrice.toFixed(2)}`],
      ['Total Amount', `INR ${booking.totalAmount.toFixed(2)}`],
      ['Payment Status', booking.paymentStatus],
      ['Confirmed At', booking.confirmedAt ? new Date(booking.confirmedAt).toUTCString() : 'N/A'],
    ];

    rows.forEach(([label, value]) => {
      doc.fillColor('#64748b').fontSize(10).font('Helvetica-Bold').text(label, 48, y, { width: 160 });
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica').text(String(value), 210, y, { width: 330 });
      y += 22;
    });

    // Footer
    y += 28;
    doc.rect(48, y, 499, 60).fill('#f8fafc').strokeColor('#e2e8f0').stroke();
    doc.fillColor('#334155').fontSize(9).font('Helvetica').text(
      'Please present this confirmation PDF and a valid photo ID at the venue entrance. ' +
        'Each booking code is unique and verified once at check-in. ' +
        'Issued by Flash Ticket Engine.',
      62,
      y + 16,
      { width: 470, lineGap: 4 }
    );

    doc.end();
  });
}

module.exports = { generateTicketPdf };
