const balance = document.getElementById('balance');
const money_plus = document.getElementById('money-plus');
const money_minus = document.getElementById('money-minus');
const list = document.getElementById('list');
const form = document.getElementById('form');
const text = document.getElementById('text');
const amount = document.getElementById('amount');

const entryCount = document.getElementById('entry-count');
const typeExpense = document.getElementById('type-expense');
const typeIncome = document.getElementById('type-income');
const amountPrefix = document.getElementById('amount-prefix');
const formHeading = document.getElementById('form-heading');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit');
const textError = document.getElementById('text-error');
const amountError = document.getElementById('amount-error');

const ratioWrap = document.getElementById('ratio-wrap');
const ratioBar = document.getElementById('ratio-bar');
const ratioIncome = document.getElementById('ratio-income');
const ratioExpense = document.getElementById('ratio-expense');
const ratioCaption = document.getElementById('ratio-caption');

const filterBtns = document.querySelectorAll('.filter-btn');
const emptyState = document.getElementById('empty-state');
const emptyTitle = document.getElementById('empty-title');
const emptyDesc = document.getElementById('empty-desc');
const resetFilterBtn = document.getElementById('reset-filter-btn');

const undoBar = document.getElementById('undo-bar');
const undoText = document.getElementById('undo-text');
const undoBtn = document.getElementById('undo-btn');

const historyFooter = document.getElementById('history-footer');
const visibleSummary = document.getElementById('visible-summary');
const defaultActions = document.getElementById('footer-default-actions');
const confirmActions = document.getElementById('footer-confirm-actions');
const exportBtn = document.getElementById('export-btn');
const clearBtn = document.getElementById('clear-btn');
const confirmClearBtn = document.getElementById('confirm-clear-btn');
const cancelClearBtn = document.getElementById('cancel-clear-btn');
const liveAnnouncer = document.getElementById('live-announcer');

const currencyFormatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

function formatCurrency(value) {
    return currencyFormatter.format(Math.abs(value));
}

function loadTransactions() {
    try {
        const raw = localStorage.getItem('transactions');
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
            (item) =>
                item &&
                typeof item.text === 'string' &&
                Number.isFinite(Number(item.amount))
        ).map((item) => ({
            id: item.id,
            text: item.text,
            amount: Number(item.amount)
        }));
    } catch {
        return [];
    }
}

let transactions = loadTransactions();
let activeFilter = 'all';
let editingId = null;
let lastDeleted = null;
let undoTimer = null;
const dirtyFields = new WeakSet();

function announce(message) {
    liveAnnouncer.textContent = '';
    requestAnimationFrame(() => {
        liveAnnouncer.textContent = message;
    });
}

function setFieldError(input, errorEl, shown, customMessage) {
    if (customMessage) errorEl.textContent = customMessage;
    errorEl.hidden = !shown;
    input.classList.toggle('has-error', shown);
    input.setAttribute('aria-invalid', shown ? 'true' : 'false');

    const errorId = input.dataset.error;
    if (!errorId) return;
    const ids = (input.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
    else input.removeAttribute('aria-describedby');
}

function syncAmountPrefix() {
    const isIncome = typeIncome.checked;
    amountPrefix.textContent = isIncome ? '+$' : '\u2212$';
    amountPrefix.classList.toggle('is-income', isIncome);
}

function resetFormMode() {
    editingId = null;
    formHeading.textContent = 'Add transaction';
    submitBtn.textContent = 'Add transaction';
    cancelEditBtn.hidden = true;
    form.reset();
    typeExpense.checked = true;
    syncAmountPrefix();
    setFieldError(text, textError, false);
    setFieldError(amount, amountError, false);
    dirtyFields.delete(text);
    dirtyFields.delete(amount);
    list.querySelectorAll('.is-editing').forEach((el) => el.classList.remove('is-editing'));
}

function generateID() {
    let id;
    do {
        id = Math.floor(Math.random() * 1000000);
    } while (transactions.some((tx) => tx.id === id));
    return id;
}

function validateTextField() {
    if (!text.value.trim()) {
        setFieldError(text, textError, true, 'Please enter a short description.');
        return false;
    }
    setFieldError(text, textError, false);
    return true;
}

function validateAmountField() {
    const rawAmount = amount.value.trim();
    const numericAmount = Number(rawAmount);
    if (!rawAmount || !Number.isFinite(numericAmount) || numericAmount === 0) {
        setFieldError(amount, amountError, true, 'Please enter a non-zero amount.');
        return false;
    }
    setFieldError(amount, amountError, false);
    return true;
}

function addTransaction(e) {
    e.preventDefault();

    const trimmedText = text.value.trim();
    const numericAmount = Number(amount.value.trim());

    const textOk = validateTextField();
    const amountOk = validateAmountField();

    if (!textOk || !amountOk) {
        (textOk ? amount : text).focus();
        return;
    }

    const magnitude = Math.abs(numericAmount);
    const signedAmount = numericAmount < 0
        ? -magnitude
        : typeExpense.checked
            ? -magnitude
            : magnitude;

    if (editingId !== null) {
        const index = transactions.findIndex((tx) => String(tx.id) === String(editingId));
        if (index !== -1) {
            transactions[index] = {
                id: editingId,
                text: trimmedText,
                amount: signedAmount
            };
            updateLocalStorage();
            announce(`Updated ${trimmedText}`);
        }
        resetFormMode();
        init();
        text.focus();
        return;
    }

    const transaction = {
        id: generateID(),
        text: trimmedText,
        amount: signedAmount
    };

    transactions.push(transaction);
    updateLocalStorage();
    resetClearConfirm();

    if (
        (activeFilter === 'income' && transaction.amount < 0) ||
        (activeFilter === 'expense' && transaction.amount > 0)
    ) {
        activeFilter = 'all';
    }

    resetFormMode();
    init();
    announce(`Added ${transaction.text}, ${transaction.amount < 0 ? 'expense' : 'income'} of $${formatCurrency(transaction.amount)}`);
    text.focus();
}

function createIcon(pathData) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', pathData);
    svg.appendChild(path);
    return svg;
}

function addTransactionDOM(transaction) {
    const isExpense = transaction.amount < 0;
    const sign = isExpense ? '\u2212' : '+';

    const item = document.createElement('li');
    item.classList.add(isExpense ? 'minus' : 'plus');
    if (String(editingId) === String(transaction.id)) item.classList.add('is-editing');
    item.dataset.id = String(transaction.id);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'tx-text';
    nameSpan.textContent = transaction.text;

    const amountSpan = document.createElement('span');
    amountSpan.className = 'tx-amount';
    amountSpan.textContent = `${sign}$${formatCurrency(transaction.amount)}`;

    const actions = document.createElement('div');
    actions.className = 'tx-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'row-btn';
    editBtn.dataset.action = 'edit';
    editBtn.dataset.id = String(transaction.id);
    editBtn.setAttribute('aria-label', `Edit ${transaction.text}`);
    editBtn.title = 'Edit';
    editBtn.appendChild(createIcon('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'row-btn row-btn-delete';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.dataset.id = String(transaction.id);
    deleteBtn.setAttribute('aria-label', `Delete ${transaction.text}`);
    deleteBtn.title = 'Delete';
    deleteBtn.appendChild(createIcon('M18 6 6 18M6 6l12 12'));

    actions.append(editBtn, deleteBtn);
    item.append(nameSpan, amountSpan, actions);
    list.appendChild(item);
}

function updateValues() {
    const amounts = transactions.map((transaction) => transaction.amount);
    const total = amounts.reduce((acc, item) => acc + item, 0);
    const income = amounts
        .filter((item) => item > 0)
        .reduce((acc, item) => acc + item, 0);
    const expense = amounts
        .filter((item) => item < 0)
        .reduce((acc, item) => acc + item, 0) * -1;

    balance.textContent = `${total < 0 ? '\u2212' : ''}$${formatCurrency(total)}`;
    balance.classList.toggle('is-negative', total < 0);
    money_plus.textContent = `+$${formatCurrency(income)}`;
    money_minus.textContent = `\u2212$${formatCurrency(expense)}`;

    const count = transactions.length;
    entryCount.textContent = count === 0
        ? 'No entries yet'
        : `${count} ${count === 1 ? 'entry' : 'entries'}`;

    const combined = income + expense;
    if (combined > 0) {
        const incomePct = Math.round((income / combined) * 100);
        const expensePct = 100 - incomePct;
        ratioIncome.style.width = `${incomePct}%`;
        ratioExpense.style.width = `${expensePct}%`;
        ratioBar.setAttribute('aria-label', `Income ${incomePct} percent, expense ${expensePct} percent`);
        ratioCaption.textContent = `${incomePct}% income \u00b7 ${expensePct}% expense`;
        ratioWrap.hidden = false;
    } else {
        ratioWrap.hidden = true;
    }
}

function getFilteredTransactions() {
    if (activeFilter === 'income') {
        return transactions.filter((tx) => tx.amount > 0);
    }
    if (activeFilter === 'expense') {
        return transactions.filter((tx) => tx.amount < 0);
    }
    return transactions;
}

function updateFilterButtons() {
    filterBtns.forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.filter === activeFilter ? 'true' : 'false');
    });
}

function startEditTransaction(id) {
    const tx = transactions.find((item) => String(item.id) === String(id));
    if (!tx) return;

    editingId = tx.id;
    text.value = tx.text;
    amount.value = String(Math.abs(tx.amount));
    if (tx.amount < 0) typeExpense.checked = true;
    else typeIncome.checked = true;
    syncAmountPrefix();

    formHeading.textContent = 'Edit transaction';
    submitBtn.textContent = 'Save changes';
    cancelEditBtn.hidden = false;
    setFieldError(text, textError, false);
    setFieldError(amount, amountError, false);

    list.querySelectorAll('li').forEach((li) => {
        li.classList.toggle('is-editing', li.dataset.id === String(tx.id));
    });
    text.focus();
    text.select();
}

function showUndo(tx, index) {
    clearTimeout(undoTimer);
    lastDeleted = { transaction: tx, index };
    undoText.textContent = `Removed "${tx.text}"`;
    undoBar.hidden = false;

    undoTimer = setTimeout(() => {
        lastDeleted = null;
        undoBar.hidden = true;
    }, 6000);
}

function undoLastDelete() {
    if (!lastDeleted) return;
    const { transaction, index } = lastDeleted;
    clearTimeout(undoTimer);
    const insertAt = Math.min(Math.max(index, 0), transactions.length);
    transactions.splice(insertAt, 0, transaction);
    lastDeleted = null;
    undoBar.hidden = true;
    updateLocalStorage();
    init();
    announce(`Restored ${transaction.text}`);
}

function removeTransaction(id) {
    const index = transactions.findIndex((transaction) => String(transaction.id) === String(id));
    if (index === -1) return;

    const [removed] = transactions.splice(index, 1);
    if (editingId !== null && String(editingId) === String(id)) {
        resetFormMode();
    }

    updateLocalStorage();
    showUndo(removed, index);
    init();
    announce(`Removed ${removed.text}`);
}

function resetClearConfirm() {
    defaultActions.hidden = false;
    confirmActions.hidden = true;
}

function exportCSV() {
    if (!transactions.length) return;
    const escapeCell = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
        ['Description', 'Type', 'Amount'],
        ...transactions.map((tx) => [
            escapeCell(tx.text),
            tx.amount < 0 ? 'Expense' : 'Income',
            tx.amount.toFixed(2)
        ])
    ];
    const csv = rows.map((row) => row.join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'expenses.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    announce('Exported transactions to expenses.csv');
}

function updateLocalStorage() {
    localStorage.setItem('transactions', JSON.stringify(transactions));
}

function init() {
    updateFilterButtons();
    list.innerHTML = '';

    const filtered = getFilteredTransactions();
    filtered.forEach(addTransactionDOM);
    updateValues();

    const hasAny = transactions.length > 0;
    const hasVisible = filtered.length > 0;

    list.hidden = !hasVisible;
    emptyState.hidden = hasVisible;

    if (!hasVisible) {
        if (!hasAny) {
            emptyTitle.textContent = 'No transactions yet';
            emptyDesc.textContent = 'Add your first income or expense on the left to start tracking.';
            resetFilterBtn.hidden = true;
        } else {
            emptyTitle.textContent = `No ${activeFilter} entries`;
            emptyDesc.textContent = `You have ${transactions.length} saved ${transactions.length === 1 ? 'entry' : 'entries'} in other views.`;
            resetFilterBtn.hidden = false;
        }
    }

    historyFooter.hidden = !hasAny;
    if (hasAny) {
        const net = filtered.reduce((acc, tx) => acc + tx.amount, 0);
        const netSign = net < 0 ? '\u2212' : '';
        visibleSummary.textContent = activeFilter === 'all'
            ? `${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'} total`
            : `Showing ${filtered.length} of ${transactions.length} (${netSign}$${formatCurrency(net)})`;
    }
}

form.addEventListener('submit', addTransaction);

typeExpense.addEventListener('change', syncAmountPrefix);
typeIncome.addEventListener('change', syncAmountPrefix);

text.addEventListener('input', () => {
    dirtyFields.add(text);
    if (text.value.trim()) setFieldError(text, textError, false);
});

text.addEventListener('blur', () => {
    if (dirtyFields.has(text)) validateTextField();
});

amount.addEventListener('input', () => {
    dirtyFields.add(amount);
    const val = amount.value.trim();
    if (val.startsWith('-') && !typeExpense.checked) {
        typeExpense.checked = true;
        syncAmountPrefix();
    }
    const num = Number(val);
    if (val && Number.isFinite(num) && num !== 0) {
        setFieldError(amount, amountError, false);
    }
});

amount.addEventListener('blur', () => {
    if (dirtyFields.has(amount)) validateAmountField();
});

cancelEditBtn.addEventListener('click', () => {
    resetFormMode();
    text.focus();
});

list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.action === 'edit') {
        startEditTransaction(id);
    } else if (btn.dataset.action === 'delete') {
        removeTransaction(id);
    }
});

filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        resetClearConfirm();
        init();
    });
});

resetFilterBtn.addEventListener('click', () => {
    activeFilter = 'all';
    init();
});

undoBtn.addEventListener('click', undoLastDelete);

exportBtn.addEventListener('click', exportCSV);

clearBtn.addEventListener('click', () => {
    defaultActions.hidden = true;
    confirmActions.hidden = false;
    confirmClearBtn.focus();
});

cancelClearBtn.addEventListener('click', () => {
    resetClearConfirm();
    clearBtn.focus();
});

confirmClearBtn.addEventListener('click', () => {
    transactions = [];
    lastDeleted = null;
    clearTimeout(undoTimer);
    undoBar.hidden = true;
    resetFormMode();
    resetClearConfirm();
    activeFilter = 'all';
    updateLocalStorage();
    init();
    announce('Cleared all transactions');
});

document.addEventListener('keydown', (e) => {
    if (e.isComposing || e.key !== 'Escape') return;
    if (!confirmActions.hidden) {
        resetClearConfirm();
        clearBtn.focus();
    } else if (editingId !== null) {
        resetFormMode();
        text.focus();
    }
});

syncAmountPrefix();
init();
