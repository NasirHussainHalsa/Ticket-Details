import { LightningElement, track } from 'lwc';
import getTicketForGuest from '@salesforce/apex/TicketFlowController.getTicketForGuest';
import updateTicket from '@salesforce/apex/TicketFlowController.updateTicket';
import reassignTicket from '@salesforce/apex/TicketFlowController.reassignTicket';
import getTicketHistory from '@salesforce/apex/TicketFlowController.getTicketHistory';
import addTicketComment from '@salesforce/apex/TicketFlowController.addTicketComment';


export default class TicketDetails extends LightningElement {
    @track ticket;
    @track showAssignModal = false;
    @track assignEmail = '';
    @track assignComment = '';
    @track isAssigning = false;
    recordId;
    currentUserEmail;

    @track historyRecords = [];
    @track historyColumns;

    @track isLoading = false;

    @track activeCommentTicketId = null;
    @track commentText = '';
    @track isSaving = false;


    statusOptions = [
        { label: 'Assigned', value: 'Assigned' },
        { label: 'In Progress', value: 'In Progress' },
        { label: 'Pending Information', value: 'Pending Information' },
        { label: 'On Hold', value: 'On Hold' },
        { label: 'Resolved / Closed', value: 'Resolved / Closed' }
    ];

    showMessage = false;
    toastMessage = '';
    toastVariant = '';

    get toastClass() {
        return `custom-toast ${this.toastVariant}`;
    }

    showToast(message, variant) {
        this.toastMessage = message;
        this.toastVariant = variant;
        this.showMessage = true;

        setTimeout(() => {
            this.showMessage = false;
        }, 3000);
    }


    connectedCallback() {
        const params = new URLSearchParams(window.location.search);
        this.recordId = params.get('recordId');
        this.currentUserEmail = params.get('email');
        this.currentUserName = params.get('name');

        
        this.historyColumns = [
            { label: 'Field', fieldName: 'Field' },
            { label: 'Old Value', fieldName: 'OldValue' },
            { label: 'New Value', fieldName: 'NewValue' },
            { label: 'Changed By', fieldName: 'ChangedByName' },
            { label: 'Changed On', fieldName: 'CreatedDateFormatted' }
        ];

        if (this.recordId) {
            this.loadTicket();
            this.loadHistory();


        }


    }

    loadTicket() {
        getTicketForGuest({ ticketId: this.recordId })
            .then(result => {
                this.ticket = result;
            })
            .catch(() => {
                this.ticket = null;
            });
    }

    loadHistory() {
        getTicketHistory({ ticketId: this.recordId })
            .then(result => {

                this.historyRecords = result.map(row => {

                    return {
                        id: row.Id,
                        field: this.formatFieldLabel(row.Field),
                        oldValue: row.OldValue ?? '—',
                        newValue: row.NewValue ?? '—',
                        changedBy: this.currentUserName || 'User',
                        changedOn: new Date(row.CreatedDate)
                            .toLocaleString()
                    };
                });

            })
            .catch(error => {
                console.error(error);
            });
    }

    formatFieldLabel(apiName) {

        const fieldMap = {
            Status__c: 'Status',
            Assigned_To__c: 'Assigned To',
            Assigned_By__c: 'Assigned By',
            Deadline__c: 'Deadline',
            Task_Description__c: 'Subject'
        };

        return fieldMap[apiName] || apiName;
    }

    handleChange(event) {
        const field = event.target.dataset.field;
        const value = event.target.value;

        this.ticket = {
            ...this.ticket,
            [field]: value
        };
    }


    async saveTicket() {

        this.isLoading = true;

        console.log("save clicked")
        try {
            await updateTicket({
            ticketId: this.ticket.Id,
            status: this.ticket.Status__c,
            subject: this.ticket.Task_Description__c,
            description: this.ticket.Creative_Other_Brief__c,
            deadline: this.ticket.Deadline__c,
            remarks: this.ticket.NOTES_REMARKS__c
        });


            this.showToast('Ticket updated successfully', 'success');

            this.loadTicket();
            this.loadHistory();
            this.isLoading = false;


            console.log("save successfull");

        } catch (e) {
            console.log("en erorr occured while saving: ", e.body.message);
            this.showToast('Updated Failed: ' + e.body.message, 'error');
        }

    }

    openAssignModal() {
        this.assignEmail = '';
        this.assignComment = '';
        this.showAssignModal = true;
    }

    closeAssignModal() {
        this.showAssignModal = false;
    }

    handleAssignChange(event) {
        const field = event.target.dataset.field;
        this[field] = event.target.value;
    }

    async handleAssign() {
        this.isLoading = true;
        if (!this.assignEmail || !this.assignComment) {
            this.showToast('Email and Comment are required', 'error');
            return;
        }

        try {
            this.isLoading = true;
            this.isAssigning = true;

            await reassignTicket({
                ticketId: this.ticket.Id,
                email: this.assignEmail,
                comment: this.assignComment,
                reassignedByEmail: this.currentUserEmail
            });


            this.showToast('Ticket reassigned successfully', 'success');

            this.showAssignModal = false;
            this.loadTicket(); // refresh UI

            
            this.loadHistory();
            this.isLoading = false;


        } catch (e) {
            this.showToast('Reassignment Failed: ' + (e.body?.message || ''), 'error');
        } finally {
            this.isAssigning = false;
        }
    }


    async handleActionClick(event) {
        const ticketId = event.target.dataset.id;
        const action = event.target.dataset.action;
        this.isLoading = true;

        try {
            this.isSaving = true;

            if (action === 'comment') {
                console.log('comment clicked');
                this.activeCommentTicketId = ticketId;
                this.commentText = '';
            }

        } catch (e) {
            this.showToast('Error', e.body?.message || 'Action failed', 'error');
        } finally {
            this.isSaving = false;
            this.isLoading = false;
        }

    }

    handleCommentChange(event) {
        this.commentText = event.target.value;
    }

    async handleAddComment() {
        try {
            this.isSaving = true;

            await addTicketComment({
                ticketId: this.recordId,
                commentText: this.commentText
            });

            this.showToast('Success', 'Comment added', 'success');

            this.activeCommentTicketId = null;
            this.commentText = '';

            await this.loadTicket();
            await this.loadHistory();

        } catch (e) {
            this.showToast('Error',
                e.body?.message || 'Failed to add comment',
                'error');
        } finally {
            this.isSaving = false;
        }
    }

    handleCancelComment() {
        this.activeCommentTicketId = null;
        this.commentText = '';
    }

}