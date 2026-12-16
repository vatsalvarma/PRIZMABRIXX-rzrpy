package com.plotguard.repository;

import com.plotguard.entity.Payment;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
  Optional<Payment> findByRazorpayOrderId(String razorpayOrderId);
  Optional<Payment> findByRazorpayPaymentId(String razorpayPaymentId);
  List<Payment> findByUserIdOrderByCreatedAtDesc(Long userId);
  @Query("SELECT p FROM Payment p LEFT JOIN p.project pr WHERE pr.owner.id = :uid OR p.user.id = :uid ORDER BY p.createdAt DESC")
  List<Payment> findByProjectOwnerOrUserOrderByCreatedAtDesc(@Param("uid") Long ownerOrUserId);
  List<Payment> findAllByOrderByCreatedAtDesc();
  void deleteByProjectId(Long projectId);
  void deleteByUserId(Long userId);
}

