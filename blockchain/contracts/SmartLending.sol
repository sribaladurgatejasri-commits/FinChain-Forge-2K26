// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Local test-chain only. Amounts are whole simulated INR units, not ETH or rupees.
contract SmartLending {
    enum Status { None, Submitted, Approved, Rejected, Disbursed, Repaid }
    enum Kind { Application, Risk, Decision, Document, Disbursement, Repayment }
    struct Loan { bytes32 borrower; uint256 principal; uint256 paid; uint16 riskBps; Status status; bytes32 docHash; uint256 events; }
    address public immutable operator;
    mapping(bytes32 => Loan) public loans;
    event Audit(bytes32 indexed loanId, Kind indexed kind, bytes32 digest, uint256 ordinal);
    error Unauthorized();
    error InvalidState();
    error InvalidAmount();
    error MissingDocument();
    error InvalidEvidence();
    modifier onlyOperator(){if(msg.sender!=operator) revert Unauthorized(); _;}
    constructor(){operator=msg.sender;}
    function _record(bytes32 id, Kind kind, bytes32 digest) private {
        if(digest==bytes32(0)) revert InvalidEvidence();
        emit Audit(id,kind,digest,++loans[id].events);
    }
    function submit(bytes32 id, bytes32 borrower, uint256 principal, uint16 riskBps, bytes32 applicationDigest, bytes32 riskDigest) external onlyOperator {
        if(loans[id].status!=Status.None) revert InvalidState();
        if(principal==0 || riskBps>10000 || borrower==bytes32(0)) revert InvalidAmount();
        Loan storage l=loans[id]; l.borrower=borrower; l.principal=principal; l.riskBps=riskBps; l.status=Status.Submitted;
        _record(id,Kind.Application,applicationDigest);
        _record(id,Kind.Risk,riskDigest);
    }
    function decide(bytes32 id,bool approved,bytes32 digest) external onlyOperator {
        Loan storage l=loans[id]; if(l.status!=Status.Submitted) revert InvalidState();
        l.status=approved?Status.Approved:Status.Rejected;
        _record(id,Kind.Decision,digest);
    }
    function document(bytes32 id, bytes32 contentHash, bytes32 digest) external onlyOperator {
        Loan storage l=loans[id]; if(l.status!=Status.Approved || l.docHash!=bytes32(0)) revert InvalidState();
        if(contentHash==bytes32(0)) revert InvalidEvidence();
        l.docHash=contentHash; _record(id,Kind.Document,digest);
    }
    function disburse(bytes32 id,bytes32 digest) external onlyOperator {
        Loan storage l=loans[id]; if(l.status!=Status.Approved) revert InvalidState();
        if(l.docHash==bytes32(0)) revert MissingDocument();
        l.status=Status.Disbursed; _record(id,Kind.Disbursement,digest);
    }
    function repay(bytes32 id,uint256 amount,bytes32 digest) external onlyOperator {
        Loan storage l=loans[id]; if(l.status!=Status.Disbursed) revert InvalidState();
        if(amount==0 || amount>l.principal-l.paid) revert InvalidAmount();
        l.paid+=amount; if(l.paid==l.principal) l.status=Status.Repaid;
        _record(id,Kind.Repayment,digest);
    }
}
