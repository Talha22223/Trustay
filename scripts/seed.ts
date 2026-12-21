import 'dotenv/config';
import { Pool } from 'pg';

const SEED_UNIT = {
  name: '2215 Damac Maison Prive B',
  address: 'Marasi Drive, Business Bay, Dubai, UAE',
  detUnitCode: 'BUS-PRI-4XHKY',
  receptionEmail:
    process.env.SEED_RECEPTION_EMAIL ?? 'reception.priveb@damacmaison-dubai.ae',
  googleMapsUrl:
    'https://maps.google.com/?q=DAMAC+Maison+Prive+Marasi+Drive+Business+Bay+Dubai',
  checkInTime: '15:00',
  checkOutTime: '12:00',
  wifiSsid: process.env.SEED_WIFI_SSID ?? 'TruStay-PriveB-2215',
  wifiPassword: process.env.SEED_WIFI_PASSWORD ?? 'PriveBay2215!Stay',
  parkingLevel: 'Podium Level P3',
  parkingBay: 'Bay B-215',
  parkingInstructions: [
    'Complimentary covered residential parking is assigned at Podium Level P3, Bay B-215 (Tower B).',
    'Enter via the Marasi Drive Tower B basement ramp and inform lobby security of Unit 2215.',
    'Confirm parking during pre-arrival intake so TruStay Operations registers your vehicle and access badge with Damac Maison Prive Tower B reception.',
    'Maximum vehicle height clearance is 2.1m. Take Tower B elevator directly from P3 to Floor 22.',
  ].join('\n'),
  facilitiesInfo: {
    pool: {
      name: 'Canal-View Temperature-Controlled Infinity Pool',
      floor: 'Podium Level P4',
      hours: '07:00 – 22:00 daily',
      rules:
        'Proper swimwear required. Children under 12 must be accompanied by an adult. Pool towels available at the P4 deck attendant desk.',
    },
    gym: {
      name: 'Technogym Fitness & Wellness Center',
      floor: 'Podium Level P4',
      hours: '06:00 – 23:00 daily',
      rules:
        'Athletic shoes and workout towel required. Access via resident lobby pass or Tower B reception assistance.',
    },
    sauna: {
      name: 'Separate Ladies & Gents Steam Room and Sauna',
      floor: 'Podium Level P4 (Wellness Wing)',
      hours: '07:00 – 22:00 daily',
      rules: 'Shower before entering. Minimum age 16 years.',
    },
    kidsClub: {
      name: 'Kids Club & Play Lounge',
      floor: 'Podium Level P4',
      hours: '09:00 – 20:00 daily',
      rules: 'Parental supervision required for children under 6.',
    },
    concierge: {
      name: '24/7 Reception & Building Security',
      floor: 'Ground Lobby (Tower B)',
      hours: '24 hours / 7 days',
      rules:
        'All registered guests must present original Passport or Emirates ID matching the pre-arrival DET registration.',
    },
  },
  houseRules: [
    '• Dubai DET Compliance: All staying guests must submit Passport or Emirates ID before arrival as mandated by Dubai Department of Economy & Tourism (DET).',
    '• Quiet Hours: 22:00 – 08:00 strictly observed out of respect for Tower B residents.',
    '• No Smoking Indoors: Strictly non-smoking inside the apartment (AED 1,000 deep-cleaning penalty). Smoking is permitted only on the balcony with the sliding door fully closed.',
    '• No Parties or Events: Unauthorized gatherings, loud music, or commercial photography are strictly prohibited.',
    '• Visitors: Unregistered overnight guests are not permitted. Daytime visitors must register at Tower B reception with valid ID.',
    '• Pets: Pets are not permitted in Damac Maison Prive Tower B.',
    '• Security Deposit: A refundable AED 1,500 security deposit covers damages, lost access cards, or house rule breaches.',
  ].join('\n'),
  localTips: [
    {
      category: 'Promenade & Walks',
      name: 'Marasi Drive & Dubai Water Canal Boardwalk',
      distance: '1 min walk (directly outside Tower B)',
      note: 'Scenic waterfront promenade ideal for morning jogs, sunset walks, and floating cafés.',
    },
    {
      category: 'Landmarks & Shopping',
      name: 'The Dubai Mall & Burj Khalifa',
      distance: '7 min drive / 2.6 km',
      note: 'World-class shopping, Dubai Fountain evening shows every 30 minutes from 18:00, and Burj Khalifa observation decks.',
    },
    {
      category: 'Public Transit',
      name: 'Business Bay Metro Station (Red Line)',
      distance: '6 min drive / 1.9 km',
      note: 'Direct Red Line link to DXB Airport Terminal 1 & 3, DIFC, Mall of the Emirates, and Dubai Marina.',
    },
    {
      category: 'Supermarket & Essentials',
      name: 'Carrefour Market & Spinneys (Bay Avenue)',
      distance: '4 min walk / 450 m',
      note: 'Open daily 07:00 – 23:00 for fresh groceries, pharmacy, and specialty coffee.',
    },
    {
      category: 'Dining',
      name: 'Bay Avenue & Marasi Waterfront Restaurants',
      distance: '3–6 min walk',
      note: 'Wide selection of Levantine, Emirati, Italian, Indian, and specialty cafés along the canal.',
    },
  ],
  checkoutInstructions: [
    '1. Standard check-out time is 12:00 PM (noon). Please message us early if you wish to request a late check-out (subject to availability).',
    '2. Ensure all windows and the balcony door are securely latched, and switch off A/C units, lights, and kitchen appliances.',
    '3. Dispose of bagged household waste in the garbage chute room located along the Floor 22 corridor near the service elevator.',
    '4. Double-check closets, safe box, bathroom cabinets, and bedside outlets for passports, chargers, and personal belongings.',
    '5. Close the main entrance door firmly behind you and verify the ALMUHARK Keyless smart lock engages automatically (or tap Lock in the Keyless app).',
    '6. Need luggage storage after 12:00 PM? Tower B Ground Lobby concierge can tag and store bags short-term on request.',
  ].join('\n'),
  nightlyRateAed: 780.0,
  cleaningFeeAed: 250.0,
  tourismDirhamPerNightAed: 10.0,
  securityDepositAed: 1500.0,
};

async function seed(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required to seed the database.');
  }

  const useSsl = process.env.DATABASE_SSL !== 'false';
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `
      INSERT INTO public.admin_settings (
        id,
        auto_send_reception_email,
        retention_days,
        ops_alert_email,
        ops_whatsapp_number,
        updated_by
      )
      VALUES (1, FALSE, 90, $1, $2, 'seed-script')
      ON CONFLICT (id) DO UPDATE SET
        ops_alert_email = COALESCE(public.admin_settings.ops_alert_email, EXCLUDED.ops_alert_email),
        ops_whatsapp_number = COALESCE(public.admin_settings.ops_whatsapp_number, EXCLUDED.ops_whatsapp_number)
      `,
      [
        process.env.SEED_OPS_ALERT_EMAIL ?? 'ops@trustay.ae',
        process.env.SEED_OPS_WHATSAPP ?? '+971500000000',
      ]
    );

    const unitResult = await client.query<{ id: string; name: string; det_unit_code: string }>(
      `
      INSERT INTO public.units (
        name,
        address,
        det_unit_code,
        reception_email,
        google_maps_url,
        check_in_time,
        check_out_time,
        wifi_ssid,
        wifi_password,
        parking_level,
        parking_bay,
        parking_instructions,
        facilities_info,
        house_rules,
        local_tips,
        checkout_instructions,
        nightly_rate_aed,
        cleaning_fee_aed,
        tourism_dirham_per_night_aed,
        security_deposit_aed
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13::jsonb, $14, $15::jsonb, $16, $17, $18, $19, $20
      )
      ON CONFLICT (det_unit_code) DO UPDATE SET
        name = EXCLUDED.name,
        address = EXCLUDED.address,
        reception_email = EXCLUDED.reception_email,
        google_maps_url = EXCLUDED.google_maps_url,
        check_in_time = EXCLUDED.check_in_time,
        check_out_time = EXCLUDED.check_out_time,
        wifi_ssid = EXCLUDED.wifi_ssid,
        wifi_password = EXCLUDED.wifi_password,
        parking_level = EXCLUDED.parking_level,
        parking_bay = EXCLUDED.parking_bay,
        parking_instructions = EXCLUDED.parking_instructions,
        facilities_info = EXCLUDED.facilities_info,
        house_rules = EXCLUDED.house_rules,
        local_tips = EXCLUDED.local_tips,
        checkout_instructions = EXCLUDED.checkout_instructions,
        nightly_rate_aed = EXCLUDED.nightly_rate_aed,
        cleaning_fee_aed = EXCLUDED.cleaning_fee_aed,
        tourism_dirham_per_night_aed = EXCLUDED.tourism_dirham_per_night_aed,
        security_deposit_aed = EXCLUDED.security_deposit_aed
      RETURNING id, name, det_unit_code
      `,
      [
        SEED_UNIT.name,
        SEED_UNIT.address,
        SEED_UNIT.detUnitCode,
        SEED_UNIT.receptionEmail,
        SEED_UNIT.googleMapsUrl,
        SEED_UNIT.checkInTime,
        SEED_UNIT.checkOutTime,
        SEED_UNIT.wifiSsid,
        SEED_UNIT.wifiPassword,
        SEED_UNIT.parkingLevel,
        SEED_UNIT.parkingBay,
        SEED_UNIT.parkingInstructions,
        JSON.stringify(SEED_UNIT.facilitiesInfo),
        SEED_UNIT.houseRules,
        JSON.stringify(SEED_UNIT.localTips),
        SEED_UNIT.checkoutInstructions,
        SEED_UNIT.nightlyRateAed,
        SEED_UNIT.cleaningFeeAed,
        SEED_UNIT.tourismDirhamPerNightAed,
        SEED_UNIT.securityDepositAed,
      ]
    );

    const seededUnit = unitResult.rows[0];

    await client.query(
      `
      INSERT INTO public.audit_logs (
        unit_id,
        actor_type,
        actor_id,
        action,
        new_state
      )
      VALUES ($1, 'system', 'seed-script', 'unit.seeded', $2::jsonb)
      `,
      [
        seededUnit?.id ?? null,
        JSON.stringify({
          name: SEED_UNIT.name,
          det_unit_code: SEED_UNIT.detUnitCode,
        }),
      ]
    );

    await client.query('COMMIT');

    console.log(
      `[seed] Seeded unit: ${seededUnit?.name} (${seededUnit?.det_unit_code}) [id=${seededUnit?.id}]`
    );
    console.log('[seed] Ensured admin_settings singleton row.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err: unknown) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
