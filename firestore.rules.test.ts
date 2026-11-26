import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, getDocs, query, where } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function runSecurityRulesTests() {
  testEnv = await initializeTestEnvironment({
    projectId: 'reliable-circle-153bd',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });

  const userA = testEnv.authenticatedContext('userA', { email: 'clientea@example.com', email_verified: true });
  const userB = testEnv.authenticatedContext('userB', { email: 'clienteb@example.com', email_verified: true });
  const spoofedAdmin = testEnv.authenticatedContext('spoof', { email: 'Syferott@gmail.com', email_verified: false });
  const realAdmin = testEnv.authenticatedContext('admin1', { email: 'Syferott@gmail.com', email_verified: true });
  const unauth = testEnv.unauthenticatedContext();

  // 1. Unauthenticated Quote Creation -> FAIL
  await assertFails(
    setDoc(doc(unauth.firestore(), 'quotes/q1'), {
      userId: 'userA',
      clientName: 'Teste',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'pendente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 2. Unverified Email Spoof Admin -> FAIL
  await assertFails(getDocs(collection(spoofedAdmin.firestore(), 'quotes')));

  // 3. Self-Assigned Admin Role on Signup -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Cliente A',
      email: 'clientea@example.com',
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid User Creation -> SUCCEED
  await assertSucceeds(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Cliente A',
      email: 'clientea@example.com',
      role: 'customer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 4. Role Escalation on Update -> FAIL
  await assertFails(
    updateDoc(doc(userA.firestore(), 'users/userA'), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    })
  );

  // 5. PII Blanket Read -> FAIL
  await assertFails(getDoc(doc(userB.firestore(), 'users/userA')));

  // 6. Shadow / Ghost Field Injection -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'quotes/q_ghost'), {
      userId: 'userA',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'pendente',
      isApproved: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 7. Quote Owner Spoofing -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'quotes/q_spoof'), {
      userId: 'userB',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'pendente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 8. State Shortcutting on Create -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'quotes/q_state'), {
      userId: 'userA',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'orcado',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid Quote Creation -> SUCCEED
  await assertSucceeds(
    setDoc(doc(userA.firestore(), 'quotes/q_valid'), {
      userId: 'userA',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'pendente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Unauthorized Admin Notes Injection -> FAIL
  await assertFails(
    updateDoc(doc(userA.firestore(), 'quotes/q_valid'), {
      adminNotes: 'Desconto 100%',
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Terminal State Tampering (cancel then attempt edit) -> FAIL
  await assertSucceeds(
    updateDoc(doc(userA.firestore(), 'quotes/q_valid'), {
      status: 'cancelado',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(userA.firestore(), 'quotes/q_valid'), {
      quantity: '5000',
      updatedAt: serverTimestamp(),
    })
  );

  // 11. Oversized String Poisoning -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'quotes/q_big'), {
      userId: 'userA',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      observations: 'a'.repeat(1500),
      status: 'pendente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 12. Client Timestamp Forgery -> FAIL
  await assertFails(
    setDoc(doc(userA.firestore(), 'quotes/q_time'), {
      userId: 'userA',
      clientName: 'Cliente A',
      clientPhone: '21999999999',
      category: 'offset',
      categoryName: 'Gráfica Offset',
      product: 'Cartões',
      quantity: '1000',
      paper: 'Couché 300g',
      finishing: 'Verniz UV',
      hasArtwork: 'sim',
      status: 'pendente',
      createdAt: new Date(0),
      updatedAt: serverTimestamp(),
    })
  );

  // Owner list query -> SUCCEED, unfiltered list -> FAIL
  await assertSucceeds(
    getDocs(query(collection(userA.firestore(), 'quotes'), where('userId', '==', 'userA')))
  );
  await assertFails(getDocs(collection(userA.firestore(), 'quotes')));

  // Real Admin list & update -> SUCCEED
  await assertSucceeds(getDocs(collection(realAdmin.firestore(), 'quotes')));
  await assertSucceeds(
    updateDoc(doc(realAdmin.firestore(), 'quotes/q_valid'), {
      status: 'orcado',
      adminNotes: 'Valor R$ 180,00',
      updatedAt: serverTimestamp(),
    })
  );

  await testEnv.cleanup();
}
